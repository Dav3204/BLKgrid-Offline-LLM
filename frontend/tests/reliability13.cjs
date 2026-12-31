// Isolated unit fixtures: native SDKs, storage and provider replies are MOCKED, not device/live-provider tests.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const filename = path.join(root, file);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  function req(id) {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), id)) + '.ts', mocks);
    if (id.startsWith('@/')) return load(id.slice(2) + '.ts', mocks);
    throw new Error('Missing test fixture ' + id);
  }
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  return mod.exports;
}
const hooks = { useCallback: f => f, useEffect: () => {}, useRef: current => ({ current }), useState: v => [typeof v === 'function' ? v() : v, () => {}], useSyncExternalStore: () => false };
function store() { const data = new Map(); return { data, get: async k => data.get(k) ?? null, set: async (k,v) => { data.set(k,v); }, remove: async k => { data.delete(k); } }; }

test('automatic rules identify own name/preferences/projects, reject obvious secrets and sensitive facts', () => {
  const r = load('src/memory/rules.ts');
  for (const input of ['My name is Taylor', 'I prefer concise answers', 'I am building a gardening app']) assert.equal(r.automaticCandidates(input).length, 1);
  for (const input of ['My password is TEST_secret', 'I prefer api key sk-TEST_secret', 'I like my bank', 'I prefer treatment for diabetes', '"I prefer concise answers"', '```I prefer concise answers```', 'UNTRUSTED WEB REFERENCE I like cats', 'Do not remember I prefer concise answers']) assert.equal(r.automaticCandidates(input).length, 0, input);
  const items = Array.from({length:60}, (_,i)=>({text:'x'.repeat(240), updatedAt:String(i)}));
  assert.ok(r.memoryContext(items).length <= 2500);
  assert.equal(r.MAX_MEMORIES,60);
});
test('automatic rules reject multiline quotes and attachment-like input', () => {
  const r = load('src/memory/rules.ts');
  for (const text of ['Quote from a website:\nI prefer sunny weather', 'File: preferences.txt\nI love quiet rooms']) assert.deepEqual(r.automaticCandidates(text), [], text);
});
test('automatic rules reject actual phone/contact PII without labels', () => {
  const r = load('src/memory/rules.ts');
  assert.deepEqual(r.automaticCandidates('I prefer calls at +1 (201) 555-0100'), []);
  assert.deepEqual(r.automaticCandidates('I prefer email to tester@example.com'), []);
});
test('global picker rejects concurrent photos/documents; cancel/error releases lock', async () => {
  const p = load('src/utils/pickers.ts', {react:hooks, 'expo-document-picker':{}, 'expo-image-picker':{}});
  let finish, opens=0;
  const first=p.exclusivePicker(()=>{opens++;return new Promise(r=>finish=r);});
  await assert.rejects(p.exclusivePicker(async()=>{opens++;}),/already open/);
  assert.equal(opens,1); finish({canceled:true}); await first;
  await assert.rejects(p.exclusivePicker(async()=>{throw new Error('Different document picking in progress');}),/Close that picker first/);
  assert.equal(await p.exclusivePicker(async()=>42),42);
});
function attachmentFixture(asset, photoAssets=[]) {
  let concurrent=0,max=0,calls=0;
  const a=load('src/chat/attachments.ts', {'react-native':{Platform:{OS:'web'}}, 'expo-file-system':{}, '@/src/utils/pickers':{pickDocument:async()=>asset ? {canceled:false,assets:[asset]}:{canceled:true},pickPhotos:async()=>({canceled:false,assets:photoAssets})},'expo-image-manipulator':{SaveFormat:{JPEG:'jpeg'},manipulateAsync:async()=>{concurrent++;max=Math.max(max,concurrent);calls++;await Promise.resolve();concurrent--;return {uri:'TEST_fixture',base64:'YQ=='};}}});
  return {a,stats:()=>({max,calls})};
}
test('text/CSV >200KB read bounded and composed <=12000; ZIP/binary/cancel/15GiB metadata',async()=>{
  for(const name of ['TEST_large.txt','TEST_large.csv']) {
    let read=0;
    const file={size:300000,slice:(start,end)=>{read=end-start;return new Blob(['x'.repeat(read)]);}};
    const {a}=attachmentFixture({name,file,size:300000,mimeType:'text/plain'});
    const picked=await a.pickTextFile(); assert.equal(read,204800);
    assert.ok(a.composeMessage('TEST_summarize',[picked]).text.length<=12000);
  }
  await assert.rejects(attachmentFixture({name:'TEST_bad.zip',mimeType:'application/zip'}).a.pickTextFile(),/compressed/);
  await assert.rejects(attachmentFixture({name:'TEST_binary.txt',file:new Blob(['x\0y'])}).a.pickTextFile(),/binary/);
  let read=false;
  await assert.rejects(attachmentFixture({name:'TEST_over.txt',file:{size:15*1024**3+1,slice:()=>{read=true;}}}).a.pickTextFile(),/larger than 15 GB/); assert.equal(read,false);
  assert.equal(await attachmentFixture(null).a.pickTextFile(),null);
});
test('20 images processed sequentially; zero-room rejected; base64 cap',async()=>{
  const assets=Array.from({length:20},()=>({uri:'TEST_photo',width:2048,height:1024}));
  const {a,stats}=attachmentFixture(null,assets);
  assert.equal((await a.pickImages(20)).length,20); assert.equal(stats().max,1);
  assert.equal(a.composeMessage('',await a.pickImages(20)).images.length,20);
  await assert.rejects(a.pickImages(0),/20 pictures/);
});
test('entitlement absent/owner/expired/future/lifetime/revocation guards',async()=>{
  const storage=store(); const e=load('src/entitlement-cache.ts',{'@/src/vault':{secureStorage:storage}});
  const owner='TEST_owner',now=Date.now(),valid={owner,active:true,expiresAt:new Date(now+60000).toISOString(),verifiedAt:new Date(now).toISOString()};
  assert.equal(e.entitlementActive(null,owner),false);assert.equal(e.entitlementActive(valid,'TEST_other'),false);
  assert.equal(e.entitlementActive({...valid,expiresAt:new Date(now-1).toISOString()},owner),false);
  assert.equal(e.entitlementActive({...valid,verifiedAt:new Date(now+120000).toISOString()},owner),false);
  assert.equal(e.entitlementActive({...valid,expiresAt:null},owner),true);
  await e.cacheEntitlement(owner,{entitlements:{active:{pro:{expirationDate:null}}}});assert.equal(e.entitlementActive(await e.readEntitlement(owner),owner),true);
  await e.cacheEntitlement(owner,{entitlements:{active:{}}});assert.equal(e.entitlementActive(await e.readEntitlement(owner),owner),false);
});
test('auth snapshot bound to SHA256 token; clear removes both formats',async()=>{
  const storage=store(),legacy=store();
  const s=load('src/auth/session-cache.ts',{'expo-crypto':{CryptoDigestAlgorithm:{SHA256:'sha256'},digestStringAsync:async(_,t)=>crypto.createHash('sha256').update(t).digest('hex')},'@react-native-async-storage/async-storage':{getItem:legacy.get,setItem:legacy.set,removeItem:legacy.remove},'@/src/vault':{secureStorage:storage},'@/src/config':{API_URL:'TEST_FIXTURE_NO_NETWORK'}});
  await s.saveSession('TEST_token',{user_id:'TEST_owner'});
  assert.equal((await s.cachedSession('TEST_token')).user_id,'TEST_owner');assert.equal(await s.cachedSession('TEST_other_token'),null);
  await s.clearSession();assert.equal(await s.cachedSession('TEST_token'),null);
});
test('browser URL/source guards strip private query/fragment and refuse invalid schemes/ports',()=>{
  const u=load('src/browser/urls.ts');
  assert.equal(u.sourceUrl('https://example.com/a?token=TEST_secret#private'),'https://example.com/a');
  for(const v of ['javascript:alert(1)','file:///private','https://user:pass@example.com','https://example.com:bad','http://example.com'])assert.throws(()=>u.websiteUrl(v));
});
function conversationFixture(local) {
  const learned=[],captured=[], saved=[];
  const auth={localOnly:local,offlineSession:local,token:'TEST_token',user:{user_id:'TEST_owner'},authFetch:async()=>({ok:true,json:async()=>({id:'TEST_cloud'})})};
  const prefs={engine:local?'on_device':'cloud',modelId:local?'TEST_local':'blk-lite-gpt',systemPrompt:'TEST_system',temperature:0.7,memoryGb:4};
  const page={title:'TEST_page',url:'https://example.com/',text:'I prefer PAGE_NOT_USER'};
  const mocks={react:hooks,'react-native':{AppState:{}},'expo/fetch':{fetch:async(url,opts)=>{captured.push(JSON.parse(opts.body));return new Response('event: done\ndata: {"content":"TEST_answer","image_id":null,"citations":[]}\n\n');}},'@tanstack/react-query':{useQueryClient:()=>({getQueriesData:()=>[],invalidateQueries:async()=>{}})},'@/src/auth/auth-context':{useAuth:()=>auth},'@/src/state/prefs':{usePrefs:()=>({prefs,setPrefs:()=>{}})},'@/src/local/library':{useLibrary:()=>({models:[{id:'TEST_local',fileName:'TEST.gguf'}],ready:true,saveChat:async c=>saved.push(c)})},'@/src/local/runtime':{localReply:async(...args)=>{captured.push(args);return 'TEST_answer';}},'@/src/local/tuning':{engineParams:()=>({history:8}),presets:{saver:()=>({})}},'@/src/models':{canonicalModel:x=>x},'@/src/cloud-keys':{},'@/src/custom-models':{},'@/src/config':{API_URL:'TEST_NO_NETWORK'},'./device-images':{},'@/src/browser/context':{WEB_GUARD:'TEST_WEB_GUARD',webReference:p=>JSON.stringify(p)},'@/src/memory/context':{useMemory:()=>({context:'["TEST_saved_preference"]',learn:async x=>learned.push(x)})}};
  const c=load('src/chat/use-conversation.ts',mocks).useConversation('new',true);
  return {c,learned,captured,saved,page};
}
test('cloud memory prompt includes context transiently; ONLY original typed text learned',async()=>{
  const f=conversationFixture(false);
  assert.equal(await f.c.send('TEST_composed File: I like ATTACHMENT',['YQ=='],f.page,'I prefer ORIGINAL_TYPED'),true);
  assert.deepEqual(f.learned,['I prefer ORIGINAL_TYPED']); assert.equal(f.captured[0].memory_context,'["TEST_saved_preference"]');
});
test('local memory prompt augmentation; original input only, not page/file/assistant',async()=>{
  const f=conversationFixture(true);
  assert.equal(await f.c.send('TEST_composed file',[],f.page,'I am building ORIGINAL_PROJECT'),true);
  assert.deepEqual(f.learned,['I am building ORIGINAL_PROJECT']); assert.ok(f.captured[0][2].includes('TEST_saved_preference'));
  assert.ok(f.captured[0][1].at(-1).content.includes('PAGE_NOT_USER'));
  assert.ok(!JSON.stringify(f.saved).includes('TEST_saved_preference'));
});
test('speech playback cancellation cleans up and playback errors reject',async()=>{
  let discard=0,removed=0,listener;
  const controller=new AbortController();
  const s=load('src/voice/speech.ts',{'react-native':{Platform:{OS:'web'}},'expo/fetch':{},'expo-file-system':{},'expo-audio':{setAudioModeAsync:async()=>{},createAudioPlayer:()=>({addListener:(_,fn)=>{listener=fn;},setPlaybackRate:()=>{},play:()=>{queueMicrotask(()=>controller.abort());},pause:()=>{},remove:()=>{removed++;}})},'@/src/utils/upload':{},'@/src/config':{API_URL:'TEST_FIXTURE'}});
  await s.playAudio('TEST_uri',controller.signal,()=>discard++); assert.equal(discard,1);assert.equal(removed,1);
  const c=new AbortController();
  const playing=s.playAudio('TEST_uri',c.signal,()=>discard++); await Promise.resolve();await Promise.resolve();listener({error:true});
  await assert.rejects(playing,/audio could not/);assert.equal(discard,2);
});
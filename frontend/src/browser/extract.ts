// Executed only after "Use page in chat". No cookies, storage, input values or frames are read.
export function extractionScript(requestId: string) {
  return `(function(){
    try {
      var text = '', scanned = 0;
      var blocked = !!document.querySelector('input[type="password"],input[autocomplete="one-time-code"]');
      var root = document.querySelector('article') || document.querySelector('main') || document.body;
      if (!blocked && root) {
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        var node;
        while ((node = walker.nextNode()) && text.length < 4000 && ++scanned < 5000) {
          var parent = node.parentElement;
          if (!parent || parent.closest('script,style,noscript,form,input,textarea,select,button,[contenteditable],[hidden],[aria-hidden="true"],svg,iframe')) continue;
          var css = getComputedStyle(parent);
          if (css.display === 'none' || css.visibility === 'hidden' || css.opacity === '0' || !parent.getClientRects().length) continue;
          var words = node.textContent.replace(/\\s+/g, ' ').trim();
          if (words) text += words + '\\n';
        }
      }
      window.ReactNativeWebView.postMessage(JSON.stringify({type:'page-excerpt',requestId:${JSON.stringify(requestId)},url:location.href,title:document.title.slice(0,160),text:text.slice(0,4000),blocked:blocked}));
    } catch (_) { window.ReactNativeWebView.postMessage(JSON.stringify({type:'page-excerpt',requestId:${JSON.stringify(requestId)},error:true})); }
  })(); true;`;
}

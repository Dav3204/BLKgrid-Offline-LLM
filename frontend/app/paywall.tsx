import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PurchasesPackage } from 'react-native-purchases';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { storeIsSimulated, useSubscription } from '@/src/subscription';
import { usePlan } from '@/src/plan';
import { Glass, GlassButton, Icon, Notice } from '@/src/components/ui';
import { Sheet } from '@/src/components/sheet';
import { tap, tapSuccess } from '@/src/haptics';

type PlanId = 'monthly' | 'annual' | 'lifetime';
// Shown when the store has not sent live prices. Live store prices always take priority.
const plans: { id: PlanId; title: string; price: string; per: string; note: string; badge?: string }[] = [
  { id: 'monthly', title: 'Monthly', price: '$15', per: 'per month', note: 'First month free, then $15 a month. Cancel any time.', badge: '1 month free' },
  { id: 'annual', title: 'Yearly', price: '$130', per: 'per year', note: 'About $10.83 a month, billed once a year. Cancel any time.', badge: 'Save 28%' },
  { id: 'lifetime', title: 'Lifetime', price: '$300', per: 'one time', note: 'Pay once and keep Premium. No renewals.' },
];
const free = ['GPT Lite and Gemini Lite', '20 messages a day', 'Slower replies', 'Stops when you leave the app'];
const premiumLines = ['No daily message limit on the built-in lite models', 'Full-speed replies', 'Offline models that run on your phone', 'Connect your own OpenAI, Anthropic, Gemini and Perplexity keys (their usage fees are billed to you by that company and are not included)', 'Replies keep going in the background', 'Every performance control'];
const periods: Record<string, string> = { DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' };

function trialText(pkg?: PurchasesPackage | null) {
  const intro = pkg?.product.introPrice;
  if (!intro || intro.price !== 0) return null;
  const unit = periods[intro.periodUnit] || 'period';
  return `${intro.periodNumberOfUnits} ${unit}${intro.periodNumberOfUnits === 1 ? '' : 's'} free`;
}

export default function Paywall() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const { localOnly, signOut } = useAuth(); const sub = useSubscription(); const { premium, viaCode, redeem } = usePlan();
  const [chosen, setChosen] = useState<PlanId>('monthly'); const [confirm, setConfirm] = useState(false); const [error, setError] = useState(''); const [note, setNote] = useState('');
  const [codeOpen, setCodeOpen] = useState(false); const [code, setCode] = useState(''); const [codeBusy, setCodeBusy] = useState(false); const [codeError, setCodeError] = useState('');
  const offering = sub.offerings?.current;
  const packages: Record<PlanId, PurchasesPackage | null> = { monthly: offering?.monthly ?? null, annual: offering?.annual ?? null, lifetime: offering?.lifetime ?? null };
  const live = !!(packages.monthly || packages.annual || packages.lifetime);
  const selected = plans.find(p => p.id === chosen)!; const pkg = packages[chosen];
  const trial = live ? trialText(pkg) : chosen === 'monthly' ? '1 month free' : null;
  const price = pkg?.product.priceString || selected.price;
  const close = () => router.canGoBack() ? router.back() : router.replace('/chat/new');
  const buy = async () => {
    if (!pkg) return; setConfirm(false); setError('');
    try { await sub.purchase(pkg); tapSuccess(); close(); }
    catch (e: any) { if (!e?.userCancelled) setError(e?.message === 'identity_not_ready' ? 'Your account isn’t linked for purchases yet. Reopen the app and try again.' : 'The purchase didn’t go through. You have not been charged. Please try again.'); }
  };
  const subscribe = () => {
    tap(); setError(''); setNote('');
    if (sub.isLoading) { setNote('Still loading prices from the store. Try again in a moment.'); return; }
    if (!pkg) { setError('Purchases can’t be completed yet because the store isn’t connected in this build. You have not been charged.'); return; }
    if (!sub.identityReady) { setError(sub.identityError || 'Your account isn’t linked for purchases yet. Reopen the app and try again.'); return; }
    if (storeIsSimulated) setConfirm(true); else void buy();
  };
  const restore = async () => { setError(''); setNote(''); if (!sub.available) { setError('Purchases can’t be restored yet because the store isn’t connected in this build.'); return; } try { const info = await sub.restore(); setNote(info.entitlements.active.pro ? 'Premium restored.' : 'No previous purchase was found for this account.'); } catch { setError('Could not restore purchases. Please try again.'); } };
  const applyCode = async () => { if (!code.trim() || codeBusy) return; setCodeBusy(true); setCodeError(''); try { await redeem(code); tapSuccess(); setCodeOpen(false); setCode(''); setNote('Code applied. Premium is unlocked on this account.'); } catch (e: any) { setCodeError(e.message); } finally { setCodeBusy(false); } };
  return <View testID="paywall-screen" style={s.root}>
    <View style={[s.header, { paddingTop: insets.top + 8 }]}><GlassButton testID="paywall-close" icon="close" sf="xmark" label="Close" onPress={close} /></View>
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Text testID="paywall-title" style={s.title}>BLKgrid Premium</Text>
      <Text testID="paywall-status" style={s.subtitle}>{premium ? (viaCode && !sub.isSubscribed ? 'Premium is unlocked on this account with an access code.' : 'You’re on Premium. Thank you.') : 'No daily limit, full speed, offline models and your own keys.'}</Text>
      {!premium && <View testID="paywall-plans" accessibilityRole="radiogroup" style={s.plans}>{plans.map(plan => { const on = plan.id === chosen; const livePkg = packages[plan.id]; const liveTrial = trialText(livePkg); const badge = live ? liveTrial : plan.badge;
        return <Pressable key={plan.id} testID={`plan-${plan.id}`} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${plan.title}, ${livePkg?.product.priceString || plan.price} ${plan.per}`} onPress={() => { tap(); setChosen(plan.id); setError(''); }} style={[s.plan, on && s.planOn]}>
          <View style={[s.radio, on && s.radioOn]}>{on && <Icon name="checkmark" sf="checkmark" size={13} color={colors.onInk} />}</View>
          <View style={s.flex}><View style={s.planTop}><Text style={s.planTitle}>{plan.title}</Text>{!!badge && <View style={[s.badge, on && s.badgeOn]}><Text style={[s.badgeText, on && s.badgeTextOn]}>{badge}</Text></View>}</View><Text style={s.planNote}>{plan.note}</Text></View>
          <View style={s.priceBox}><Text testID={`plan-${plan.id}-price`} style={s.price}>{livePkg?.product.priceString || plan.price}</Text><Text style={s.per}>{plan.per}</Text></View>
        </Pressable>; })}</View>}
      {!!sub.identityError && !premium && <Notice testID="paywall-identity-error" text={sub.identityError} error />}
      {!!error && <Notice testID="paywall-error" text={error} error />}{!!note && <Notice testID="paywall-note" text={note} />}
      <Glass style={s.card}><Text style={s.cardTitle}>Premium includes</Text>{premiumLines.map(line => <View key={line} style={s.line}><Icon name="checkmark" sf="checkmark" size={15} /><Text style={s.lineText}>{line}</Text></View>)}</Glass>
      <View style={s.freeCard}><Text style={s.cardTitle}>Free includes</Text>{free.map(line => <View key={line} style={s.line}><View style={s.dot} /><Text style={[s.lineText, s.muted]}>{line}</Text></View>)}</View>
      {!premium && !localOnly && <Pressable testID="paywall-code-toggle" accessibilityRole="button" style={s.link} onPress={() => { setCodeOpen(v => !v); setCodeError(''); }}><Text style={s.linkText}>Have an access code?</Text></Pressable>}
      {codeOpen && !premium && <View testID="paywall-code-form" style={s.codeRow}><TextInput testID="paywall-code-input" style={s.codeInput} value={code} onChangeText={setCode} placeholder="Enter code" placeholderTextColor={colors.muted} autoCapitalize="characters" autoCorrect={false} secureTextEntry maxLength={64} onSubmitEditing={applyCode} /><Pressable testID="paywall-code-apply" accessibilityRole="button" disabled={!code.trim() || codeBusy} style={[s.codeButton, !code.trim() && s.disabled]} onPress={applyCode}>{codeBusy ? <ActivityIndicator color={colors.onInk} /> : <Text style={s.codeButtonText}>Apply</Text>}</Pressable></View>}
      {!!codeError && codeOpen && <Notice testID="paywall-code-error" text={codeError} error />}
      <Text testID="paywall-terms" style={s.small}>No hidden fees. You pay only the price shown{trial ? ' after the free trial' : ''}. {chosen === 'lifetime' ? 'Lifetime is a single payment with no renewal.' : 'Subscriptions renew automatically until cancelled; cancel any time in your App Store account settings, at least 24 hours before renewal.'}{live ? '' : ' Prices are in US dollars; the App Store shows the final price in your currency before you confirm.'}</Text>
      <View style={s.links}><Pressable testID="paywall-billing-link" style={s.link} onPress={() => router.push('/legal/billing')}><Text style={s.linkText}>Billing and refunds</Text></Pressable><Pressable testID="paywall-terms-link" style={s.link} onPress={() => router.push('/legal/terms')}><Text style={s.linkText}>Terms</Text></Pressable><Pressable testID="paywall-privacy-link" style={s.link} onPress={() => router.push('/legal/privacy')}><Text style={s.linkText}>Privacy</Text></Pressable></View>
    </ScrollView>
    {!premium && <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}><View style={[s.footer, { paddingBottom: insets.bottom + 10 }]}>
      {localOnly ? <Pressable testID="paywall-signin" accessibilityRole="button" style={s.button} onPress={() => { void signOut(); }}><Text style={s.buttonText}>Sign in to continue</Text></Pressable>
        : <Pressable testID="paywall-subscribe" accessibilityRole="button" disabled={sub.isPurchasing} style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={subscribe}>{sub.isPurchasing ? <ActivityIndicator color={colors.onInk} /> : <Text testID="paywall-subscribe-label" style={s.buttonText}>{trial ? `Start ${trial} · then ${price}/month` : chosen === 'lifetime' ? `Buy Lifetime · ${price}` : `Subscribe · ${price}/${chosen === 'annual' ? 'year' : 'month'}`}</Text>}</Pressable>}
      <View style={s.footerLinks}>{!localOnly && <Pressable testID="paywall-restore" accessibilityRole="button" disabled={sub.isRestoring} style={s.restore} onPress={restore}><Text style={s.linkText}>{sub.isRestoring ? 'Restoring…' : 'Restore purchases'}</Text></Pressable>}<Pressable testID="paywall-stay-free" accessibilityRole="button" style={s.restore} onPress={close}><Text style={s.stay}>Stay on Free</Text></Pressable></View>
    </View></KeyboardAvoidingView>}
    <Sheet testID="simulated-purchase-sheet" visible={confirm} title="Simulated purchase" onClose={() => setConfirm(false)}><Text style={s.small}>This is a test purchase in the preview. No money is charged. Real purchases happen through the App Store in the published app.</Text><Pressable testID="confirm-simulated-purchase" style={[s.button, s.sheetButton]} onPress={buy}><Text style={s.buttonText}>Run test purchase</Text></Pressable></Sheet>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, flex: { flex: 1 }, header: { paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'flex-end' },
  content: { paddingHorizontal: 20, paddingBottom: 24 }, title: { color: c.onSurface, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2, marginTop: 8 }, subtitle: { color: c.secondaryText, fontSize: 16, lineHeight: 24, marginTop: 8 },
  plans: { gap: 10, marginTop: 22 }, plan: { borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surfaceSecondary, borderWidth: 2, borderColor: c.surfaceSecondary }, planOn: { borderColor: c.borderStrong, backgroundColor: c.surfaceTertiary },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, planTitle: { color: c.onSurface, fontSize: 17, fontWeight: '600' }, planNote: { color: c.secondaryText, fontSize: 13, lineHeight: 18, marginTop: 4 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: c.brandTertiary }, badgeOn: { backgroundColor: c.ink }, badgeText: { color: c.onSurface, fontSize: 11, fontWeight: '600' }, badgeTextOn: { color: c.onInk },
  priceBox: { alignItems: 'flex-end', minWidth: 64 }, price: { color: c.onSurface, fontSize: 22, fontWeight: '700', letterSpacing: -.6 }, per: { color: c.secondaryText, fontSize: 12, marginTop: 2 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, radioOn: { backgroundColor: c.ink, borderColor: c.ink },
  card: { borderRadius: 26, padding: 20, marginTop: 18, gap: 12 }, freeCard: { borderRadius: 26, padding: 20, marginTop: 10, gap: 10, backgroundColor: c.surfaceSecondary }, cardTitle: { color: c.onSurface, fontSize: 17, fontWeight: '700' },
  line: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' }, lineText: { flex: 1, color: c.onSurface, fontSize: 15, lineHeight: 21, fontWeight: '400' }, muted: { color: c.secondaryText }, dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.muted, marginTop: 8, marginHorizontal: 5 },
  codeRow: { flexDirection: 'row', gap: 10, alignItems: 'center' }, codeInput: { flex: 1, height: 52, borderRadius: 18, backgroundColor: c.surfaceTertiary, color: c.onSurface, fontSize: 16, paddingHorizontal: 16 }, codeButton: { height: 52, minWidth: 88, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }, codeButtonText: { color: c.onInk, fontSize: 15, fontWeight: '600' },
  small: { color: c.secondaryText, fontSize: 12, lineHeight: 18, marginTop: 14 }, links: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 4 }, link: { minHeight: 44, justifyContent: 'center', marginTop: 4 }, linkText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' },
  footer: { paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.subtleBorder, backgroundColor: c.surface }, button: { minHeight: 56, borderRadius: 28, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, sheetButton: { marginTop: 18 }, buttonText: { color: c.onInk, fontSize: 16, fontWeight: '600', textAlign: 'center' }, disabled: { opacity: .3 }, pressed: { opacity: .7 },
  footerLinks: { flexDirection: 'row', justifyContent: 'center', gap: 28 }, restore: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, stay: { color: c.secondaryText, fontSize: 14 },
}));

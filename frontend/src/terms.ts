import { Platform } from 'react-native';

// Legal documents shown in the app. Bump TERMS_VERSION whenever the Terms change
// so everyone is asked to agree again.
export const TERMS_VERSION = '2026-06j';
export const TERMS_UPDATED = 'June 2026';
export const COMPANY = 'MEDIANstudios';
export const CONTACT_EMAIL = 'app@median-studios.com';

type Section = { title: string; body: string[]; notOnIos?: boolean };
export type LegalDocId = 'terms' | 'privacy' | 'cookies' | 'billing' | 'children';
export type LegalDoc = { title: string; summary: string[]; sections: Section[] };

const contact: Section = { title: 'Contact', body: [`${COMPANY}. Email: ${CONTACT_EMAIL}.`] };

export const termsSummary = [
  'AI answers can be wrong. Always check anything important yourself.',
  'BLKgrid is not a doctor, lawyer, financial adviser or emergency service.',
  'The Free plan gives you two built-in models with 20 messages a day. Premium is a paid plan: a monthly or yearly auto-renewing subscription, or a one-time lifetime purchase.',
  'Premium does not pay for other companies’ AI services. If you add your own API key, that company bills you directly for what you use.',
  'Children under 13 may not use the app. Ages 13 to 17 need a parent or guardian to agree first.',
  'Built-in and cloud models send your prompts to the AI company that runs the model. Offline models keep chats on your phone.',
  'Optional browsing goes online. Searches and visits go to third-party websites. You choose whether a reviewed page excerpt is shared with your chat model.',
  'Optional automatic memory saves clear preferences and projects on your device. You can review, edit, switch off or delete memories. Cloud chats share enabled memories with your chosen provider.',
  'Offline models are made by other companies, have their own licences, and can use a lot of storage, battery and heat.',
  'You are responsible for what you ask and what you do with the answers.',
  'The app is provided “as is”, with no guarantees, and our liability is limited as far as the law allows.',
];

export const termsSections: Section[] = [
  { title: '1. Agreeing to these terms', body: [
    `These Terms of Service are an agreement between you and ${COMPANY} (“BLKgrid”, “we”, “us”), the provider of the BLKgrid app. By tapping “Agree and continue”, or by using the app, you agree to them and to our Privacy Policy, Cookie Policy, Billing and Refund Policy and Children and Teens Policy. If you do not agree, do not use the app.`,
    'You must be at least 18 years old, or at least 13 and using the app with a parent or guardian who has read these terms and the Children and Teens Policy and agreed to them for you. Children under 13 may not use the app.',
  ] },
  { title: '2. What BLKgrid does', body: [
    'BLKgrid lets you chat with artificial intelligence (“AI”) models in three ways: built-in lite models that we provide, cloud models from other companies that you connect using your own API keys, and models that run on your own device (“offline models”).',
    'BLKgrid does not create these AI models and does not control what they produce.',
    'The browser opens third-party websites and free DuckDuckGo search. Saved website shortcuts are not direct app integrations. Some websites refuse embedded sign-in and require your default browser. We do not access accounts, history or cookies from Safari, Chrome or Firefox. Only share page text that you are allowed to use.',
  ] },
  { title: '3. Plans', body: [
    'Free plan: access to two built-in lite models, a limit of 20 messages per day (the allowance resets at midnight UTC and unused messages do not carry over), slower replies, replies stop if you leave the app, and two small offline models that can be downloaded in the app and run at reduced speed. Importing your own model files is not included.',
    'Premium plan: no daily message cap on the built-in models, full-speed replies, offline models, the ability to import your own model files, to connect your own API keys and your own custom model services, background replies and performance controls. Premium does not include, and we do not pay for, usage on your own API keys: the provider of each key bills you directly. “Unlimited” means no daily message cap for normal personal use; automated, shared or abusive use is not permitted and may be limited or suspended.',
    `Premium is sold as a monthly or yearly auto-renewing subscription, or as a one-time lifetime purchase. “Lifetime” means for as long as we offer the BLKgrid app; it is not a promise that the app or any particular model will always be available. We may also give Premium access by promo code or by an invite from another user, at our discretion; such access has no cash value and may be withdrawn. Prices, trials, renewal, cancellation and refunds are explained in the Billing and Refund Policy, which is part of these terms. We may change what each plan includes; changes to a paid plan will not reduce what you have already paid for during the current billing period.`,
  ] },
  { title: '4. AI answers can be wrong', body: [
    'AI models can produce answers that are inaccurate, incomplete, out of date, biased, offensive, or simply made up, even when they sound confident. Lite and offline models make more mistakes than large models.',
    'Do not rely on an answer without checking it. You are solely responsible for how you use anything the app produces, including code, calculations, summaries and written content.',
  ] },
  { title: '5. Not professional advice', body: [
    'Nothing in the app is medical, mental-health, legal, financial, tax, safety or other professional advice. Do not use the app to make decisions that could affect your health, safety, money or legal rights. Speak to a qualified professional.',
    'BLKgrid is not an emergency service. If you or someone else is in danger, contact your local emergency number.',
  ] },
  { title: '6. Built-in models, cloud models and your API keys', body: [
    'When you use a built-in or cloud model, your messages, your custom instructions and recent conversation history are sent to the company that runs that model (for example OpenAI, Google, Anthropic or Perplexity), in the case of built-in models through our AI service provider. Those companies handle the data under their own terms and privacy policies.',
    'Cloud models that are not built in only work with API keys that you add yourself. Your key is encrypted and stored only on your device. It is sent to our server over an encrypted connection with each request, used only to pass that request to the provider, and is not saved on our servers. You can remove a key at any time. All usage fees charged by a provider for your own key are between you and that provider; they are not charged by BLKgrid and are not part of your BLKgrid subscription. Keep your keys secret; you are responsible for activity on them.',
    'We are not responsible for rate limits, suspended keys, or changes and outages at any AI provider.',
  ] },
  { title: '7. Offline models and your device', body: [
    'Offline models are files created and published by other companies and individuals. Models offered for download inside the app are fetched directly from Hugging Face, a third-party website. Each model has its own licence and usage rules set by its maker, and by downloading or importing a model you agree to follow them.',
    'We do not make, check or guarantee any model. You download and import files at your own risk.',
    'Running a model on your phone is demanding. It can use several gigabytes of storage, a lot of memory and battery, and can make your device warm or slow. Downloads are large and may use mobile data; any data charges from your carrier are yours. The CPU power, performance and background settings change how hard your device works, and you choose them at your own risk. Some models will not run on some devices.',
  ] },
  { title: '8. Importing chats from other apps', body: [
    'You may import your own chat history exported from other AI apps. Only import data that belongs to you and that you are allowed to move. You are responsible for following the terms of the service you exported it from. Import formats are controlled by those services and we cannot guarantee that every file will import.',
  ] },
  { title: '9. Your content and acceptable use', body: [
    'Voices you hear in the app are generated by AI, not recorded by a person. Pictures made in the app are AI-generated; do not present them as real photographs where that would mislead people.',
    'Only attach pictures and files that you have the right to share. Do not attach pictures of other people without their permission, or anything private that is not yours.',
    'You keep whatever rights you have in what you type in, and you are responsible for it and for how you use the results. Similar or identical answers may be given to other people.',
    'You agree not to use the app to break the law; to harm, harass, deceive or exploit anyone; to create content that sexualises minors; to create malware or attack systems; to infringe anyone’s rights; to present AI output as human-made where that would mislead people; or to break the rules of any AI provider or model licence.',
  ] },
  { title: '10. Our app and intellectual property', body: [
    `The BLKgrid app, including its name, logo, design, text, software and the way it is put together, belongs to ${COMPANY} and is protected by copyright, trademark and other laws. We give you a personal, limited, non-transferable, revocable licence to use the app for your own non-commercial use.`,
    'You may not copy, modify, resell, rent, republish or redistribute the app or any part of it; decompile, disassemble or reverse-engineer it, or try to obtain its source code; scrape it or access it by automated means; remove any notices; or use any part of it, its design or its brand to build or promote a competing or copycat product.',
  ] },
  { title: '11. Availability and changes', body: [
    'Features, models and integrations may change, be limited, or be removed at any time, and the service may be interrupted. We may suspend or end access for anyone who breaks these terms.',
    'We may update these terms. If we do, the app will ask you to review and agree to the new version before you continue.',
  ] },
  { title: '12. No warranty', body: [
    'The app, the AI models and everything they produce are provided “as is” and “as available”, without warranties of any kind, whether express or implied, including accuracy, reliability, fitness for a particular purpose and non-infringement, to the fullest extent permitted by law.',
  ] },
  { title: '13. Limitation of liability', body: [
    `To the fullest extent permitted by law, ${COMPANY} and the people who build and operate BLKgrid are not liable for any indirect, incidental, special, consequential or punitive damages, or for any loss of data, profits, revenue or business, or for damage to your device, arising from your use of the app, AI output, third-party models or third-party providers. Our total liability for any claim is limited to the amount you paid us for the app in the 12 months before the claim, or 50 US dollars, whichever is greater.`,
    'Some places do not allow certain limits on liability or warranties, so parts of sections 12 and 13 may not apply to you. Nothing in these terms removes rights you have under consumer law that cannot be waived.',
  ] },
  { title: '14. Your responsibility to us', body: [
    'If someone brings a claim against us because of content you entered, how you used the app or its output, or because you broke these terms or the law, you agree to cover the resulting losses and reasonable costs, as far as the law allows.',
  ] },
  { title: '15. Apple', body: [
    'If you got the app from the Apple App Store: these terms are between you and us, not Apple. Apple is not responsible for the app or its content, has no obligation to provide support, and is a third-party beneficiary of these terms who may enforce them. Your use must also follow the App Store terms.',
  ] },
  { title: '16. Governing law and general', body: [
    `These terms are governed by the laws of the United States and of the state where ${COMPANY} is established, without regard to conflict-of-law rules, unless the consumer law where you live gives you the right to something different.`,
    'If any part of these terms cannot be enforced, the rest still applies. Not enforcing a term straight away does not mean we give it up. You can stop using the app at any time by signing out and deleting it.',
  ] },
  contact,
];

const documentsAll: Record<LegalDocId, LegalDoc> = {
  terms: { title: 'Terms of Service', summary: termsSummary, sections: termsSections },
  privacy: { title: 'Privacy Policy', summary: [
    'We do not sell your personal information and the app shows no ads.',
    'Offline chats and model files never leave your phone.',
    'Built-in and cloud chats are sent to the AI company that runs the model so it can answer.',
    'You can delete conversations, or your whole account, in the app at any time.',
  ], sections: [
    { title: '1. Who we are', body: [`BLKgrid is provided by ${COMPANY}, based in the United States. This policy explains what information the app handles and why.`] },
    { title: '2. Information stored only on your device', body: ['Your API keys (encrypted, in the device’s secure keystore), offline model files, offline chats, chats you import while using on-device-only mode, your app settings, and your acceptance of these documents are stored on your device. Offline chats and settings are encrypted on the device. None of this is stored on our servers; an API key is passed through our server only while a request you make with it is being sent to its provider. Deleting the app deletes this information.'] },
    { title: '3. Information we store on our servers', body: [
      'Account details: when you sign in with Apple or Google we receive an account identifier and, if you share them, your name and email address. Guest sessions are given a temporary identifier.',
      'Pictures and files you attach: a picture is sent to the AI company that runs the model so it can answer or edit it, and is not stored on our servers; the text of an attached file becomes part of your message and is stored with the conversation.',
      'Voice and generated pictures with your own OpenAI key: when you talk to the app using your OpenAI key, the recording is passed to OpenAI to be turned into text, and replies are passed to OpenAI to be turned into AI-generated speech; recordings and speech are not stored on our servers or on your device, and the text becomes part of the conversation. When you use offline voice models instead, your voice is turned into text and replies are turned into speech on your device, and neither is sent to us or to anyone else. Pictures you create or edit with your own OpenAI key are sent back to your device and stored only there, encrypted; they are not stored on our servers and do not move to other devices.',
      'Cloud conversations: messages you send to built-in or cloud models, the replies, imported chats saved to your account, and any generated images, so your history is available when you sign in.',
      'Usage counts, such as how many free messages you have used today, whether an access code has been applied to your account, and a session token to keep you signed in. Conversation text is encrypted where it is stored on our servers. We do not store your API keys.',
    ] },
    { title: '4. Companies that receive information', body: [
      'AI providers: prompts, custom instructions and recent conversation history are sent to the provider of the model you use (OpenAI, Google, Anthropic or Perplexity). For built-in models this goes through our AI service and hosting provider, Emergent.',
      ...(Platform.OS === 'ios' ? [] : ['PayPal: if you buy Lifetime with PayPal, PayPal processes the payment under its own privacy policy and tells us that your BLKgrid account paid. We store the PayPal order reference with your account.']),
      'Apple and RevenueCat: if you subscribe, Apple processes the payment. We never see your card details. RevenueCat, our subscription service, receives your app account identifier and purchase status so we can unlock Premium.',
      'Notifications: if you turn notifications on, your device’s push token is shared with our notification service provider and with Apple so notifications can be delivered.',
      'Hugging Face: when you download a model in the app, the file is fetched directly from Hugging Face, which sees your IP address as with any download.',
      'Optional browsing: DuckDuckGo receives searches, and websites receive your visits, IP address and anything you type on their pages. On phones the in-app browser uses a private session, separate from the app’s sign-in and other browsers. Websites can use cookies during that session. The web preview opens sites in your normal browser, which manages its own cookies and sessions.',
      'Page sharing: no webpage is automatically sent to AI. After you review and attach an excerpt, sending a message gives that excerpt to the selected model. With local models it stays on your device; with cloud models it passes through our server to the AI provider. Excerpts are used for that reply and are not saved as page history. The generated answer and source address are saved with the chat and may include information from the excerpt. Website passwords, cookies and form fields are not read by the page-sharing feature. Remove sensitive information from the editable excerpt before sending.',
      'Optional memory: when you turn on automatic memory, the app recognizes clearly stated preferences and projects in your own messages. It does not learn from webpages, attachments or AI-generated replies, and filters likely sensitive details. Memories are encrypted on this device and separated by account. Enabled memories can be included in later prompts; local inference stays on-device, while cloud prompts go to the selected provider. This is personalization using saved context, not retraining an AI model. You can inspect, edit or delete any memory. Forget everything deletes the list and disables memory; it does not delete information already present in past messages.',
      'Attachments: up to 20 pictures can be selected and resized for a message. Text-file selection is capped at 15 GB per file, subject to device storage and the operating system picker. Only bounded readable excerpts fit into a chat; the app does not upload or analyze an entire 15 GB file. ZIP archives are rejected. The selection limit is not a guarantee of full-file cloud storage or support for every document format.',
      'Sign-in: Apple or Google handle sign-in under their own privacy policies.',
      'We may also disclose information if the law requires it. We do not sell personal information or share it for advertising.',
    ] },
    { title: '5. How we use information', body: ['To provide the app and its features, keep you signed in, apply plan limits, unlock purchases, send notifications you asked for, keep the service secure and fix problems. We do not use your conversations for advertising.'] },
    { title: '6. Keeping and deleting information', body: [
      `Cloud conversations are kept until you delete them or your account is deleted. You can delete any conversation in the app, remove API keys in API keys, and download a copy of everything we hold under Settings, Your data. To delete your account and the data stored with it, open Settings and choose Delete account; this erases your account, conversations, messages, usage counts and sign-in sessions straight away, and for Sign in with Apple accounts we ask Apple to revoke the sign-in. Records of a completed PayPal payment are kept where tax or accounting law requires. Deleting your account does not cancel an App Store subscription. Information already sent to an AI provider is kept according to that provider’s policy.`,
    ] },
    { title: '7. Your choices and rights', body: [`Depending on where you live, you may have the right to access, correct, delete or receive a copy of your personal information, and to object to certain uses. Email ${CONTACT_EMAIL} and we will respond as the law requires. You can turn notifications off at any time in Settings.`] },
    { title: '8. Security', body: ['Connections to our servers are encrypted. Conversation text is encrypted where it is stored, both on our servers and on your device, and API keys are encrypted on your device. Account details such as your name, email address and sign-in identifier are stored so we can recognise your account. No system is perfectly secure, so do not put passwords, financial details or other highly sensitive information into chats.'] },
    { title: '9. Children', body: ['The app is not for children under 13, and we do not knowingly collect their information. Ages 13 to 17 may use it only with a parent or guardian’s agreement. See the Children and Teens Policy. If you believe a child under 13 has used the app, contact us and we will delete the account.'] },
    { title: '10. International use', body: ['Our servers and providers may be located in the United States and other countries. By using the app you understand your information may be processed there.'] },
    { title: '11. Changes', body: ['If we change this policy we will update the date shown in the app, and ask you to review important changes.'] },
    contact,
  ] },
  cookies: { title: 'Cookie Policy', summary: [
    'The app does not use advertising or tracking cookies.',
    'It stores a small amount of information on your device so it can work, such as keeping you signed in and remembering your settings.',
  ], sections: [
    { title: '1. What this covers', body: ['Cookies are small files a website stores in a browser. Mobile apps use similar on-device storage. This policy covers both.'] },
    { title: '2. What we store on your device', body: [
      'Essential storage only: a sign-in token so you stay signed in; your settings (appearance, text size, sliders and switches); whether you have seen the introduction and accepted the Terms; and your offline chats and model files. This storage is required for the app to function and is not used to track you across other apps or websites.',
    ] },
    { title: '3. What we do not use', body: ['No advertising cookies, no cross-app tracking, no advertising identifiers, and no third-party analytics that profile you.'] },
    { title: '4. Other companies', body: ['When you sign in with Google or Apple, a sign-in page from that company may open and may set its own cookies under its own policy. When you subscribe, Apple and RevenueCat store what is needed to recognise your purchase. Links and searches opened in the in-app browser lead to websites with their own cookie policies, including possible advertising or tracking cookies. The phone browser uses a private session that ends when you close it or return to its home screen. It does not share cookies with your AI model. Sites opened in your default browser or the web preview follow that browser’s settings; close or sign out there separately.'] },
    { title: '5. Your control', body: ['Signing out removes the sign-in token. Deleting the app removes everything it stored on your device. Because we only use essential storage, there is no cookie banner or tracking setting to switch off.'] },
    contact,
  ] },
  billing: { title: 'Billing and Refund Policy', summary: [
    'The Free plan costs nothing and never asks for payment details.',
    'Premium is $15 a month with a one-month free trial for new subscribers, $130 a year, or $300 once for lifetime access. The exact price in your currency is always shown by the App Store before you confirm.',
    'Premium does not cover fees from other AI companies. If you use your own API key, that company bills you.',
    'No hidden fees and no extra charges from us. Apple may add tax where the law requires it.',
    'Cancel any time in your App Store account settings. Refunds are handled by Apple.',
  ], sections: [
    { title: '1. Plans and prices', body: [
      'BLKgrid Free: no charge.',
      'BLKgrid Premium monthly: US$15 per month. New subscribers get a one-month free trial; the first charge is made when the trial ends unless you cancel before then.',
      'BLKgrid Premium yearly: US$130 per year, charged when you subscribe.',
      'BLKgrid Premium lifetime: US$300, charged once. It does not renew. “Lifetime” means for as long as we offer the BLKgrid app.',
      'Prices in other countries are set in local currency by the App Store and may differ. The price and any trial shown on the purchase screen at the moment you confirm is the price you pay.',
    ] },
    { title: '2. No hidden fees', body: [
      'We charge only the subscription price shown on the purchase screen. There are no sign-up fees, cancellation fees, usage fees or in-app charges from us beyond the plan you choose. Sales tax, VAT or similar taxes may be added by Apple where required by law and are shown by Apple before you pay.',
      'Costs that are not ours and are not included in any plan: fees an AI provider (such as OpenAI, Anthropic, Google or Perplexity) charges you for using your own API key with that provider. We do not pay these for you on any plan. Also not included: and any mobile data charges from your carrier, for example when downloading models.',
    ] },
    { title: '3. How billing works', body: [
      'You must be signed in to BLKgrid with Apple or Google before you can buy, so the purchase is attached to your account. Subscriptions are purchased through your Apple App Store account and payment is charged by Apple to the payment method on that account. We never receive or store your card details.',
      'Subscriptions renew automatically at the then-current price for the same period unless you cancel at least 24 hours before the end of the current period or free trial. Your account is charged for renewal within 24 hours before the period ends.',
      'If we change the price of a plan, Apple will notify you in advance and, where required, ask you to agree before the new price applies.',
    ] },
    { title: '4. Free trial', body: [
      'The one-month free trial is available once per Apple account for new monthly subscribers. If you do not cancel at least 24 hours before the trial ends, the subscription starts and you are charged the monthly price. If you cancel during the trial you are not charged, and Premium remains available until the trial ends.',
    ] },
    { title: '5. How to cancel', body: [
      'On your iPhone open Settings, tap your name, tap Subscriptions, choose BLKgrid and tap Cancel Subscription. You can also do this in the App Store app under your account. Deleting the app does not cancel a subscription.',
      'After you cancel you keep Premium until the end of the period you have paid for, then your account returns to the Free plan. Your conversations are kept.',
    ] },
    { title: '6. Refunds', body: [
      'Because purchases are made through Apple, refunds are requested from and decided by Apple, not by us; we are not able to issue App Store refunds ourselves. To request one, go to reportaproblem.apple.com, sign in, choose “Request a refund” and select your BLKgrid purchase.',
      'Except where the law requires otherwise, payments are non-refundable and we do not provide refunds or credits for partly used periods. If you have a legal right to a refund or to withdraw from a purchase where you live, nothing here limits that right.',
      `If you were charged in error or Premium did not unlock after payment, email ${CONTACT_EMAIL} and we will help you fix it or support your refund request to Apple.`,
    ] },
    { notOnIos: true, title: '7. Lifetime purchases with PayPal', body: [`On the web and on Android, Lifetime Premium (US$300, one payment) can also be bought with PayPal. The payment is taken by PayPal; we never see your card or bank details. PayPal is not offered inside the iPhone app. Refunds for PayPal purchases are handled by us, not Apple: email ${CONTACT_EMAIL} from the address on your account. We refund where the law requires it, or where Premium could not be delivered; otherwise PayPal lifetime purchases are non-refundable.`] },
    { title: '8. Promo codes and invites', body: ['We may give some people a promo code, or let users share an invite, that unlocks Premium on an account without payment. Promo codes change regularly. Codes and invites have no cash value, cannot be exchanged or refunded, may be limited in how many times they work, and may be ended by us at any time. Invites can only be passed on by people who were themselves let in by a code or an invite; buying Premium does not include invites.'] },
    { title: '9. Restoring purchases', body: ['If you reinstall the app or change phones, sign in to the same account and tap “Restore purchases” on the Premium screen.'] },
    contact,
  ] },
  children: { title: 'Children and Teens Policy', summary: [
    'Children under 13 may not use BLKgrid.',
    'Ages 13 to 17 may use it only after a parent or guardian has read the terms and agreed on this device.',
    'AI can produce content that is wrong or not suitable for young people. A parent or guardian should supervise use.',
  ], sections: [
    { title: '1. Minimum age', body: ['BLKgrid is not directed to children under 13 and they may not use it. We ask for an age group the first time the app is opened and do not allow the app to be used if the answer is under 13. We do not knowingly collect personal information from children under 13.'] },
    { title: '2. Ages 13 to 17', body: [
      'A teen may use the app only if a parent or legal guardian has read the Terms of Service, the Privacy Policy and this policy, agrees to them on the teen’s behalf, and confirms this in the app by entering their own name and ticking the consent box. The parent or guardian is responsible for the teen’s use of the app, including any purchases made on the device.',
      'The name entered by the parent or guardian and the date of consent are stored only on the device as a record of the agreement.',
    ] },
    { title: '3. What parents and guardians should know', body: [
      'AI models can give answers that are inaccurate, misleading, or not appropriate for a young person, and BLKgrid cannot guarantee that they will not. Offline models and models used with your own API key are made by other companies and apply their own safety rules, not ours. The app is not a source of medical, mental-health, legal or safety advice.',
      'We recommend that a parent or guardian supervises use, talks with the teen about checking information, and uses the device’s own parental controls, including purchase approval (for example Ask to Buy on Apple devices).',
      'Messages sent to built-in or cloud models are sent to the AI company that runs the model, as described in the Privacy Policy. Teens should not share personal details such as their full name, address, school, phone number or photos in chats.',
    ] },
    { title: '4. Purchases', body: ['Purchases must be made or approved by an adult. Refunds for purchases made by a minor without permission are requested from Apple, as described in the Billing and Refund Policy.'] },
    { title: '5. Parents’ rights', body: [`A parent or guardian can ask us what information we hold about their child, ask us to delete it, and withdraw their consent at any time by emailing ${CONTACT_EMAIL}. Withdrawing consent means the teen must stop using the app. If we learn that a child under 13 has used the app, we will delete the account and its data.`] },
    contact,
  ] },
};

// The iPhone app leaves out payment methods and unlock codes that are not offered on iPhone, and renumbers what remains.
const forPlatform = (doc: LegalDoc): LegalDoc => Platform.OS !== 'ios' ? doc : { ...doc, sections: doc.sections.filter(section => !section.notOnIos).map((section, i) => ({ ...section, title: section.title.replace(/^\d+\. /, `${i + 1}. `) })) };
export const documents: Record<LegalDocId, LegalDoc> = { terms: documentsAll.terms, privacy: forPlatform(documentsAll.privacy), cookies: documentsAll.cookies, billing: forPlatform(documentsAll.billing), children: documentsAll.children };

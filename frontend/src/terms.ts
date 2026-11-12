// Terms of Service shown on first launch. Bump TERMS_VERSION whenever the text
// changes so everyone is asked to agree again.
export const TERMS_VERSION = '2026-06';
export const TERMS_UPDATED = 'June 2026';

export const termsSummary = [
  'AI answers can be wrong. Always check anything important yourself.',
  'BLKgrid is not a doctor, lawyer, financial adviser or emergency service.',
  'Cloud models use your own API keys. Your prompts go to the provider you choose, and you pay that provider directly.',
  'Offline models run on your phone. They are made by other companies, come with their own licences, and can use a lot of storage, battery and heat.',
  'You are responsible for what you ask and what you do with the answers.',
  'The app is provided “as is”, with no guarantees, and our liability is limited as far as the law allows.',
];

export const termsSections: { title: string; body: string[] }[] = [
  { title: '1. Agreeing to these terms', body: [
    'These Terms of Service are an agreement between you and the provider of the BLKgrid app (“BLKgrid”, “we”, “us”). By tapping “Agree and continue”, or by using the app, you agree to them. If you do not agree, do not use the app.',
    'You must be at least 18 years old, or at least 13 and using the app with the permission of a parent or guardian who agrees to these terms for you.',
  ] },
  { title: '2. What BLKgrid does', body: [
    'BLKgrid lets you chat with artificial intelligence (“AI”) models in two ways: models that run on your own device (“offline models”), and cloud models from other companies that you connect using your own API keys.',
    'BLKgrid does not create these AI models and does not control what they produce.',
  ] },
  { title: '3. AI answers can be wrong', body: [
    'AI models can produce answers that are inaccurate, incomplete, out of date, biased, offensive, or simply made up, even when they sound confident. Smaller offline models make more mistakes than large cloud models.',
    'Do not rely on an answer without checking it. You are solely responsible for how you use anything the app produces, including code, calculations, summaries and written content.',
  ] },
  { title: '4. Not professional advice', body: [
    'Nothing in the app is medical, mental-health, legal, financial, tax, safety or other professional advice. Do not use the app to make decisions that could affect your health, safety, money or legal rights. Speak to a qualified professional.',
    'BLKgrid is not an emergency service. If you or someone else is in danger, contact your local emergency number.',
  ] },
  { title: '5. Cloud models and your API keys', body: [
    'Cloud models only work with API keys that you add yourself. If you add a key, it is stored encrypted with your account on our servers so we can send your requests to that provider for you. You can remove a key at any time in Settings.',
    'When you use a cloud model, your messages, your custom instructions and recent conversation history are sent to the provider you selected (for example OpenAI, Anthropic, Google or Perplexity). That provider handles the data under its own terms and privacy policy, which you are responsible for reading and following.',
    'All usage fees charged by a provider for your key are your responsibility. BLKgrid is not responsible for charges, rate limits, suspended keys, or changes and outages at any provider. Keep your keys secret; you are responsible for activity on them.',
  ] },
  { title: '6. Offline models and your device', body: [
    'Offline models are files created and published by other companies and individuals. Models offered for download inside the app are fetched directly from Hugging Face, a third-party website. Each model has its own licence and usage rules set by its maker, and by downloading or importing a model you agree to follow them.',
    'We do not make, check or guarantee any model, whether you download it in the app or import it yourself. You import files at your own risk.',
    'Running a model on your phone is demanding. It can use several gigabytes of storage, a lot of memory and battery, and can make your device warm or slow. Downloads are large and may use mobile data if you are not on Wi-Fi; any data charges are yours. The CPU power, performance and background settings change how hard your device works, and you choose them at your own risk. Some models will not run on some devices.',
  ] },
  { title: '7. Your data', body: [
    'On your device: offline model files, offline chats and your app settings are stored only on your device. Offline chats are not sent to us. Deleting the app deletes them.',
    'On our servers: if you sign in, we store your account details from your sign-in provider (such as your name and email), your cloud conversations, any images generated for you, and your encrypted API keys, so the app can work across sessions. Guest sessions are temporary and their history cannot be recovered after signing out.',
    'You can delete individual conversations in the app. Do not put sensitive personal information, passwords, or other people’s private information into chats.',
  ] },
  { title: '8. Your content and acceptable use', body: [
    'You keep whatever rights you have in what you type in, and you are responsible for it and for how you use the results. Similar or identical answers may be given to other people.',
    'You agree not to use the app to break the law; to harm, harass, deceive or exploit anyone; to create content that sexualises minors; to create malware or attack systems; to infringe anyone’s rights; to present AI output as human-made where that would mislead people; or to break the rules of any AI provider or model licence. You also agree not to misuse, disrupt or reverse-engineer the service.',
  ] },
  { title: '9. Availability and changes', body: [
    'Features, models and integrations may change, be limited, or be removed at any time, and the service may be interrupted. We may suspend or end access for anyone who breaks these terms.',
    'We may update these terms. If we do, the app will ask you to review and agree to the new version before you continue.',
  ] },
  { title: '10. No warranty', body: [
    'The app, the AI models and everything they produce are provided “as is” and “as available”, without warranties of any kind, whether express or implied, including accuracy, reliability, fitness for a particular purpose and non-infringement, to the fullest extent permitted by law.',
  ] },
  { title: '11. Limitation of liability', body: [
    'To the fullest extent permitted by law, BLKgrid and the people who build and operate it are not liable for any indirect, incidental, special, consequential or punitive damages, or for any loss of data, profits, revenue or business, or for damage to your device, arising from your use of the app, AI output, third-party models or third-party providers.',
    'Some places do not allow certain limits on liability or warranties, so parts of sections 10 and 11 may not apply to you. Nothing in these terms removes rights you have under consumer law that cannot be waived.',
  ] },
  { title: '12. Your responsibility to us', body: [
    'If someone brings a claim against BLKgrid because of content you entered, how you used the app or its output, or because you broke these terms or the law, you agree to cover the resulting losses and reasonable costs, as far as the law allows.',
  ] },
  { title: '13. General', body: [
    'If any part of these terms cannot be enforced, the rest still applies. Not enforcing a term straight away does not mean we give it up. You can stop using the app at any time by signing out and deleting it.',
  ] },
];

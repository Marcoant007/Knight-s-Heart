export const MERCHANT_IDS = ['armaria', 'estabulo', 'ferraria', 'escudaria'] as const;
export type MerchantId = typeof MERCHANT_IDS[number];
export type MerchantLine = 'saudacao' | 'compra' | 'sem_moedas';
export const MERCHANT_LINES: MerchantLine[] = ['saudacao', 'compra', 'sem_moedas'];
export const MERCHANT_VOICES: Record<MerchantId, { voiceId: string; voiceName: string; lines: Record<MerchantLine, string> }> = {
  armaria: { voiceId: 'pqHfZKP75CvOlQylNhV4', voiceName: 'Bill', lines: {
    saudacao: 'Good morning, knight. What can I get you?',
    compra: 'A deal is a deal! Come back in one piece.',
    sem_moedas: 'Empty purse? Even my forge will not work for free!',
  } },
  estabulo: { voiceId: 'CwhRBWXzGAHq8TQ4Fs17', voiceName: 'Roger', lines: {
    saudacao: 'Morning, rider! Looking for a fine horse?',
    compra: 'He is yours! Treat him well, and mind the hay bill.',
    sem_moedas: 'The horse takes pats. I take coins!',
  } },
  ferraria: { voiceId: 'EXAVITQu4vr4xnSDxMaL', voiceName: 'Sarah', lines: {
    saudacao: 'Morning! Need a lance? Your aim is not included.',
    compra: 'Sold! May it break on the right shield.',
    sem_moedas: 'Short on coin? Sawdust is cheaper!',
  } },
  escudaria: { voiceId: 'iP95p4xoKVk53GoZ742B', voiceName: 'Chris', lines: {
    saudacao: 'Welcome, my lord. A shield worthy of your colours?',
    compra: 'Yours! Now keep that fine crest in one piece.',
    sem_moedas: 'Gold on your shield, none in your purse?',
  } },
};
export type MerchantSpeech = { loja: MerchantId; line: MerchantLine; sequence: number };
export type MerchantVoiceState = { loja: MerchantId; sequence: number; state: 'playing' | 'ended'; mouthOpen: boolean };
export type MerchantVoiceAsset = {
  loja: MerchantId; line: MerchantLine; file: string; text: string; status: 'planned' | 'ready';
  sha256?: string; bytes?: number; creditCost?: number; voiceId?: string; voiceName?: string;
};
export type MerchantVoiceManifest = { version: 1; assets: MerchantVoiceAsset[] };
export const merchantVoiceFile = (loja: MerchantId, line: MerchantLine): string => `${loja}_${line}_en.mp3`;
export const isMerchant = (id: string): id is MerchantId => (MERCHANT_IDS as readonly string[]).includes(id);

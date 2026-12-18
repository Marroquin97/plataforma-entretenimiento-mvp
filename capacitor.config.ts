import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = { appId: 'com.plataforma.entretenimiento', appName: 'Entretenimiento', webDir: 'public', server: { url: process.env.CAPACITOR_SERVER_URL, androidScheme: 'https', cleartext: false } };
export default config;

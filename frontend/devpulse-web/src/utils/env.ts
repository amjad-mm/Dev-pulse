interface EnvConfig {
  appName: string;
}

export const env: EnvConfig = {
  appName: import.meta.env.VITE_APP_NAME ?? 'DevPulse',
};

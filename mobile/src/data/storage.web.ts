import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Tokens, TokenStorage } from './http';

const key = 'ih-mobile-preview-session';
export const tokenStorage: TokenStorage = {
  async load() {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) as Tokens : null;
  },
  async save(value) {
    if (value) await AsyncStorage.setItem(key, JSON.stringify(value));
    else await AsyncStorage.removeItem(key);
  },
};

export const appStorage = AsyncStorage;

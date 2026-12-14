import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Tokens, TokenStorage } from './http';
import * as SecureStore from 'expo-secure-store';

const key = 'ih-mobile-session';
export const tokenStorage: TokenStorage = {
  async load() {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? JSON.parse(raw) as Tokens : null;
  },
  async save(value) {
    if (value) await SecureStore.setItemAsync(key, JSON.stringify(value));
    else await SecureStore.deleteItemAsync(key);
  },
};

export const appStorage = AsyncStorage;

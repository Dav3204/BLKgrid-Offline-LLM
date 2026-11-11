import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
const KEY = 'session_token';
// Native credentials use the OS keychain. AsyncStorage is a preview-only fallback.
export const tokenStore = {
  get: () => Platform.OS === 'web' ? AsyncStorage.getItem(KEY) : SecureStore.getItemAsync(KEY),
  set: (value: string) => Platform.OS === 'web' ? AsyncStorage.setItem(KEY, value) : SecureStore.setItemAsync(KEY, value),
  clear: () => Platform.OS === 'web' ? AsyncStorage.removeItem(KEY) : SecureStore.deleteItemAsync(KEY),
};
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import PAGE from '../../../assets/flight.html';

/** Kevok's page out of the app itself (scripts/generate-flight-page.mjs), so the game opens at once whatever the connection. */
export async function readFlightPage(): Promise<string> {
  const page = await Asset.fromModule(PAGE).downloadAsync();
  return FileSystem.readAsStringAsync(page.localUri ?? page.uri);
}

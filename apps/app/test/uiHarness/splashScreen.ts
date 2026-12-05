// Test-only stand-in for expo-splash-screen: there is no native splash in the browser, so both calls resolve at once.
export const preventAutoHideAsync = async (): Promise<boolean> => true;
export const hideAsync = async (): Promise<void> => undefined;

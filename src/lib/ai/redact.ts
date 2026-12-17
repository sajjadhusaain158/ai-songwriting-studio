const PROVIDER_KEY = /gsk_[a-z0-9_-]{8,}/i;

export function containsProviderSecret(text: string, secrets: readonly string[] = []) {
  if (PROVIDER_KEY.test(text)) return true;

  return secrets.some((secret) => {
    const value = secret.trim();
    return value.length >= 8 && text.includes(value);
  });
}

export function hiddenSecretText(text: string, secrets: readonly string[] = []) {
  if (!containsProviderSecret(text, secrets)) return text;
  return "This text was hidden because it contained a provider secret.";
}

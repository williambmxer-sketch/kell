export const tenantIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const tenantPath = id => `/oficina/${id.toLowerCase()}/`;
export const tenantIdFromPath = path => {
  const match = /^\/oficina\/([^/]+)\/?$/.exec(path);
  return match && tenantIdPattern.test(match[1]) ? match[1].toLowerCase() : null;
};
export const pwaStorageKey = id => `kell:pwa:${id.toLowerCase()}`;
export const tenantManifestUrl = (id, name, version, storageOrigin) => {
  const params = new URLSearchParams({ tenant: id, name });
  if (version) {
    params.set('version', version);
    if (storageOrigin) params.set('storage', storageOrigin);
  }
  return `/api/pwa-manifest?${params}`;
};

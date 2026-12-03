// UVs are measured in metres. The prefix resolves to /textures/[half/]<prefix>-<map>.webp.
// With a response map bound, set roughness to 1. The value here is the untextured fallback.
export const FIELD_PBR = {
  enamel: { prefix: 'cabin-enamel', repeatMeters: 0.46, normalStrength: 0.9, roughness: 0.55, metalness: 1, metalnessMap: true },
  timber: { prefix: 'field-timber', repeatMeters: 1.4, normalStrength: 0.85, roughness: 0.58, metalness: 0, metalnessMap: false },
  rubber: { prefix: 'field-rubber', repeatMeters: 0.75, normalStrength: 0.78, roughness: 0.78, metalness: 0, metalnessMap: false },
  canvas: { prefix: 'field-canvas', repeatMeters: 0.268, normalStrength: 0.73, roughness: 0.89, metalness: 0, metalnessMap: false },
  steel: { prefix: 'field-steel', repeatMeters: 0.42, normalStrength: 0.82, roughness: 0.39, metalness: 1, metalnessMap: false },
} as const;

export type FieldFinish = keyof typeof FIELD_PBR;

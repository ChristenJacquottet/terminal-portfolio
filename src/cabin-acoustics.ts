// Listener state survives a muted visit, including an exterior entry before audio unlock.
export const beds = ["hull-wind", "prairie-wind", "utility-pump", "grow-ballast"] as const;
export type FieldBed = typeof beds[number];
export const acoustics = {
  outside: false,
  audition: null as FieldBed | null,
  sources: {
    "utility-pump": { pan: 0, presence: 0 },
    "grow-ballast": { pan: 0, presence: 0 },
  },
  changed: () => {},
};

export function setFieldOutside(outside: boolean) {
  if (outside === acoustics.outside) return;
  acoustics.outside = outside;
  acoustics.changed();
}

export function locateMachine(id: keyof typeof acoustics.sources, x: number, distanceSquared: number) {
  const source = acoustics.sources[id];
  const pan = .85 * x / Math.max(.25, Math.sqrt(distanceSquared));
  const presence = 1 / (1 + 1.4 * distanceSquared);
  if (Math.abs(pan - source.pan) < .025 && Math.abs(presence - source.presence) < .005) return;
  source.pan = pan;
  source.presence = presence;
  acoustics.changed();
}

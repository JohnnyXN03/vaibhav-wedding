// Music for each stop of the flight. Edit the song for a stop here.
//
//   stopTracks[0]  Stop 1, Hawa Mahal   (day 1 scroll)
//   stopTracks[1]  Stop 2, Amer Fort    (day 2 scroll)
//   stopTracks[2]  Stop 3, Jal Mahal    (day 3 scroll)
//
// Paths are under public/. When a stop's track differs from the one playing, the music fades
// across to it as that stop's scroll opens; when it's the same file, the song just keeps playing.
// All three use Boli Pyari Lage on / and /invite. /card uses cardTracks (Kesariya Balam) instead:
// a page picks its list with InvitePage's `tracks` prop.

export const stopTracks: string[] = [
  '/assets/boli-pyari-lage.mp3',
  '/assets/boli-pyari-lage.mp3',
  '/assets/boli-pyari-lage.mp3',
];

// /card: Kesariya Balam at every stop.
export const cardTracks: string[] = [
  '/assets/kesariya-balam.m4a',
  '/assets/kesariya-balam.m4a',
  '/assets/kesariya-balam.m4a',
];

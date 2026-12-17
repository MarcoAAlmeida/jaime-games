// Every available game, newest first: the order the landing page shows.

export interface Game {
  title: string
  /** a path here, or a full address for a game served by jaime.stream */
  url: string
  about: string
  /** how it is played: players, devices, language */
  how: string
  inProgress?: boolean
  /** early: to try, and likely to change */
  preview?: boolean
  /** 16:9 image under public/; games made here draw their own */
  thumbnail?: string
}

export const GAMES: Game[] = [
  {
    title: 'Dotrioska',
    url: '/dotrioska',
    about: 'Fly, shoot and blast through a mine inside a spinning doll. Find the keys, then the big shaft.',
    how: '1 player · phone held sideways, or keyboard',
    preview: true
  },
  {
    title: 'Two Dots Drop',
    url: '/two-dots-drop',
    about: 'Race a friend down the shaft. Bump them into the spikes and blow up their ledge with TNT.',
    how: '2 players online · phones held upright, or keyboard'
  },
  {
    title: 'One Dot Drop',
    url: '/dots-drop',
    about: 'Fall down the shaft as deep as you can. Your rocket slows you down, but the fuel runs out fast.',
    how: '1 player · phone held upright, or keyboard'
  },
  {
    title: 'Swipes',
    url: '/swipes',
    about: 'Two thumbs, no buttons. Swipe to run, tap to hop, and rocket up to the high ledges after the circle.',
    how: '1 player · phone or keyboard',
    inProgress: true
  },
  {
    title: 'Dots Chase',
    url: '/dots-chase',
    about: 'The square has 45 seconds to touch the circle. Then you swap. Share the QR code and play from two screens.',
    how: '2 players online · phone or desktop'
  },
  {
    title: 'Naval Battle',
    url: '/naval-battle',
    about: 'Hide your fleet, then hunt for theirs. Share the QR code and play from two screens.',
    how: '2 players online · phone or desktop'
  },
  {
    title: 'Tic-Tac-Toe',
    url: '/tic-tac-toe',
    about: 'Start a match, share the QR code and play from two screens.',
    how: '2 players online · phone or desktop'
  },
  {
    title: 'A Última Corrida (The Last Fare)',
    url: 'https://jaime.stream/last-fare/',
    about: 'A pulp noir story. Dalva drives a night cab, and tonight\'s passenger has a humming suitcase.',
    how: '1 player · tap or click · in Portuguese',
    inProgress: true,
    thumbnail: '/thumbs/last-fare.webp'
  },
  {
    title: 'pet-chase',
    url: 'https://jaime.stream/pet-chase/',
    about: 'The hamster is racing for the door. Catch him with the net before he gets out.',
    how: '1 player · phone or keyboard',
    inProgress: true,
    thumbnail: '/thumbs/pet-chase.webp'
  },
  {
    title: 'Tia\'s Atelier Room',
    url: 'https://jaime.stream/atelier-room/',
    about: 'Thimble-sized Tia explores her sewing room. Walk, jump and slide down walls to find the buttons.',
    how: '1 player · phone or keyboard',
    thumbnail: '/thumbs/atelier-room.webp'
  },
  {
    title: 'Tia\'s Atelier (runner)',
    url: 'https://jaime.stream/atelier/',
    about: 'Tia runs on her own. Tap to jump and collect the buttons.',
    how: '1 player · phone or keyboard',
    thumbnail: '/thumbs/atelier.webp'
  },
  {
    title: 'The hub',
    url: 'https://jaime.stream/hub/',
    about: 'Walk around the neighbourhood and talk to the gang who lives there.',
    how: '1 player · phone or keyboard',
    inProgress: true,
    thumbnail: '/thumbs/hub.webp'
  },
  {
    title: 'jah\'s platformer',
    url: 'https://jaime.stream/jah-platformer/',
    about: 'Run, jump and dash with jah, with live Strudel music.',
    how: '1 player · desktop keyboard',
    thumbnail: '/thumbs/jah-platformer.webp'
  }
]

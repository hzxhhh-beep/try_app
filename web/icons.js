const paths={
 sort:'M4 5h11M4 11h8M4 17h5M18 4v16m-4-4 4 4 4-4',
 down:'M5 9l7 7 7-7',
 cv:'M2 12q10-16 20 0-10 16-20 0ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 signal:'M2 12h3l3-8 5 16 3-10 2 4h4',
 comm:'M2 9q10-10 20 0M5 13q7-7 14 0M8 17q4-4 8 0M12 21h.1',
 conf:'M2 9 12 4l10 5-10 5L2 9ZM6 12v5q6 5 12 0v-5m4-3v8',
 ai:'M12 2c.7 6 3.6 9 10 10-6 .7-9.2 4-10 10C11 16 8 13 2 12c6-1 9-4 10-10Z M19 2v5m-2.5-2.5h5M5 17v4m-2-2h4',
 robot:'M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM12 7V3H9M8 12v2m8-2v2M1 12v4m22-4v4m-13 1h4',
 chip:'M5 5h14v14H5z M9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 code:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
 data:'M4 3v18h17M9 17v-5m5 5V5m5 12V9',
 math:'M3 5h18M8 5c0 9 0 12-3 15M16 5v12q0 4 5 2',
 atom:'M21 21C17 25-3 7 3 3 8-2 26 16 21 21ZM3 21C-2 16 16-2 21 3 26 8 8 26 3 21ZM11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
 space:'M5 14a7.4 7.4 0 0 1 13-6M19 10a7.4 7.4 0 0 1-13 6M5 10c-9 10-1 9 8 4S26 3 17 6M19 2v3m-1.5-1.5h3',
 layers:'M2 7l10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
 flask:'M8 3h8M10 3v7l-7 10q0 1 2 1h14q2 0 2-1l-7-10V3M7 15h10m-5 3h1',
 bolt:'M14 2 3 14h8l-1 8 11-13h-8l1-7Z',
 leaf:'M21 3C16 6 7 2 4 11c-2 5 3 11 9 9 8-2 8-11 8-17ZM3 22 15 10',
 dna:'M4 2C3 17 21 7 20 22M20 2C21 17 3 7 4 22M5 5h14M8 9h8M8 15h8M5 19h14',
 heart:'M3 12C-2 4 7 0 12 7c5-7 14-3 9 5l-9 9-6-6M2 12h6l2-3 3 6 2-3h4',
 brain:'M12 5a3 3 0 0 0-6 0 4 4 0 0 0-2 6 5 5 0 0 0 1 8 4 4 0 0 0 7 1 4 4 0 0 0 7-1 5 5 0 0 0 1-8 4 4 0 0 0-2-6 3 3 0 0 0-6 0v15M4 11h3l1 2m12-2h-3l-1 2M8 6v1l4 2m4 8-4-2',
 mind:'M8 21v-3H5l-1-5H2l2-4c1-9 16-9 16 2q0 4-4 7v3M9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
 trend:'M3 18l7-7 4 4 7-9M14 6h7v7',
 book:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2ZM12 6v15',
 home:'M3 4h13v16H5q-2 0-2-2ZM16 8h5v10q0 2-2 2h-3M7 8h5m-5 4h5m-5 4h3',
 save:'M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 bell:'M6 9a6 6 0 0 1 12 0q0 6 3 8H3q3-2 3-8Zm4 11q2 3 4 0',
 add:'M12 5v14M5 12h14',close:'M6 6l12 12M18 6 6 18',tick:'m5 12 5 5 9-10',
 arrow:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',out:'M5 19 19 5M6 5h13v13',
 next:'M9 5l7 7-7 7', refresh:'M3 10a9 9 0 0 1 16-3l2 3M21 4v6h-6M21 14a9 9 0 0 1-16 3l-2-3m0 6v-6h6',
 paper:'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 4h4',
 article:'M3 4h18v16H3ZM7 8h10m-10 4h10m-10 4h6',
 star:'m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z',
 copy:'M8 8h12v13H8zM4 16V3h11', clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
 tune:'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
 repo:'M8 21v-3c-4 1-4-2-6-3m14 6v-4c0-1-.4-1.5-1-2 4-.4 6-2 6-6a6 6 0 0 0-1.5-4L19 2l-4 1.5a13 13 0 0 0-6 0L5 2l-.5 3A6 6 0 0 0 3 9c0 4 2 5.6 6 6-.6.5-1 1-1 2v4'
}
function icon(name,size=20,filled=false) {
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(filled?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
}
function brand() {
 return '<div class="brand"><svg viewBox="0 0 40 40" width="37" height="37" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#345ce0"/><path d="M6 25 24 6l-4 17Z" fill="white"/><path d="m23 22 3-12 6 12Z" fill="#8de3ff"/><path d="M6 27 34 24 26 32H13Z" fill="white"/></svg>研舟</div>'
}

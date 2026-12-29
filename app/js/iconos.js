/* Íconos de línea, dibujados sobre 24×24 */
const P={
 lista:'M4 6h16M4 12h16M4 18h10',mapa:'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',monte:'M2 20 9 7l4 7 2-3 7 9zM9 7l1.6 4-1.6 1-1.6-1z',ajustes:'M4 7h9M17 7h3M4 17h3M11 17h9M13 4.5v5M7 14.5v5',
 mas:'M12 5v14M5 12h14',cerrar:'M6 6l12 12M18 6 6 18',atras:'M15 5l-7 7 7 7',capas:'M12 3 3 8l9 5 9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',ubicar:'M12 2v4M12 18v4M2 12h4M18 12h4M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',bajar:'M12 3v12M7 10.5l5 5 5-5M4 20h16',
 pausa:'M8 5v14M16 5v14',seguir:'M7 4l13 8-13 8z',parar:'M6 6h12v12H6z',pila:'M3 8h15v8H3zM18 11h3v2h-3M6 11v2M9 11v2',foto:'M4 7h4l2-3h4l2 3h4v13H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
 video:'M3 6h12v12H3zM15 10.5 21 7v10l-6-3.5',compartir:'M12 15V3M8 6.5 12 3l4 3.5M5 11v9h14v-9',borrar:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',guia:'M6 21V4M6 5h11l-2.5 3.5L17 12H6',volver:'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-2',
 nota:'M5 3h14v18H5zM8.5 8h7M8.5 12h7M8.5 16h4',agua:'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',mirador:'M2 20 9 8l4 6 2-3 7 9z',peligro:'M12 3 2 20h20zM12 10v5M12 17.6v.4',campamento:'M3 20 12 5l9 15zM12 5l-1.6-2.4M12 5l1.6-2.4M9 20l3-6 3 6',cruce:'M3 9c3-3 6-3 9 0s6 3 9 0M3 16c3-3 6-3 9 0s6 3 9 0',refugio:'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6',descanso:'M4 13h16M6 13v7M18 13v7M4 9h16v4H4z',
 flecha:'M12 3l7 17-7-4-7 4z',sol:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'};
export const ico=(n,t=22)=>`<svg class="ico" viewBox="0 0 24 24" width="${t}" height="${t}" aria-hidden="true"><path d="${P[n]||P.nota}"/></svg>`;
export const icoEl=(n,t)=>{const d=document.createElement('span');d.className='icoe';d.innerHTML=ico(n,t);return d};

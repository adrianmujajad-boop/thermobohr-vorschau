// Der lokale Ausschnitt deckt Hünenberg und die Umgebung ab. Keine Standortabfrage.
(async () => {
  const box = document.querySelector('[data-office]');
  if (!box || !window.L || !window.DecompressionStream || typeof standortDaten === 'undefined') return;
  const L = window.L;
  const point = L.latLng(47.162336, 8.435560);
  const panel = box.querySelector('[data-location-map]');
  const fallback = box.querySelector('.location-fallback');
  const reset = box.querySelector('[data-map-overview]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let map;
  try {
    const bytes = Uint8Array.from(atob(standortDaten), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const [tiles, labels] = await new Response(stream).json();
    const origin = L.point(4288, 2876);
    const extent = 4096;
    const projection = L.CRS.EPSG3857;
    const toLatLng = (x,y) => projection.pointToLatLng(L.point(x*256,y*256),13);
    const bounds = L.latLngBounds(toLatLng(4286,2874),toLatLng(4290,2878));
    const home = 13.5;
    const printed = projection.latLngToPoint(point,13).subtract(origin.multiplyBy(256));
    const fonts = {
      place:'600 13px Outfit, sans-serif', route:'bold 10px Arial, sans-serif',
      street:'500 11px Outfit, sans-serif', number:'500 10px Outfit, sans-serif'
    };
    const labelCache = new Map();
    // Filter für die gesamte Zoomstufe, damit Namen auch über Kachelgrenzen sauber laufen.
    function lettering(z,ctx) {
      if (labelCache.has(z)) return labelCache.get(z);
      const scale=2**(z-13), f=scale/16;
      const cx=printed.x*scale, cy=printed.y*scale;
      // Leaflet skaliert die gezeichnete Kachel bei halben Zoomstufen auf 71 %.
      const boxes=[[cx-32,cy-32,cx+210,cy+32]];
      const accepted=[], repeats=new Map();
      for(const [min,x,y,text,angle,kind] of labels) {
        if(min>z || (kind==='place' && min===13 && z>16)) continue;
        const px=x*f, py=y*f;
        const previous=repeats.get(text);
        if(previous?.some(([a,b])=>Math.hypot(px-a,py-b)<(kind==='number'?55:215))) continue;
        let font=fonts[kind];
        if(kind==='place') {
          if(min===13) font=z===14 ? '600 18px Outfit, sans-serif' : '600 14px Outfit, sans-serif';
          else if(z===14) font='500 15px Outfit, sans-serif';
        }
        ctx.font=font;
        const theta=angle*Math.PI/180;
        const w=ctx.measureText(text).width/2+6;
        const dx=Math.abs(Math.cos(theta))*w+Math.abs(Math.sin(theta))*8;
        const dy=Math.abs(Math.sin(theta))*w+Math.abs(Math.cos(theta))*10;
        if(boxes.some(([a,b,c,d])=>px+dx>a&&px-dx<c&&py+dy>b&&py-dy<d)) continue;
        boxes.push([px-dx-3,py-dy-2,px+dx+3,py+dy+2]);
        if(!previous) repeats.set(text,[]);
        repeats.get(text).push([px,py]);
        accepted.push({px,py,theta,kind,text,font,w,dx,dy});
      }
      labelCache.set(z,accepted);
      return accepted;
    }
    function drawNames(ctx,x,y,z) {
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      for(const item of lettering(z,ctx)) {
        const {px,py,theta,kind,text,font,w,dx,dy}=item;
        const left=px-x,top=py-y;
        if(left < -dx || left>256+dx || top < -dy || top>256+dy) continue;
        ctx.save();
        ctx.translate(left,top);
        ctx.rotate(theta);
        ctx.font=font;
        if (kind==='route') {
          ctx.fillStyle='#277449';
          ctx.strokeStyle='#bdddc8';
          ctx.lineWidth=.85;
          ctx.beginPath();
          ctx.roundRect(-w,-8,w*2,16,3);
          ctx.fill();ctx.stroke();
        } else {
          ctx.lineWidth=3.3;
          ctx.strokeStyle='#142c26';
          ctx.strokeText(text,0,0);
        }
        ctx.fillStyle=kind==='place'||kind==='route'?'#f4f9f4':'#c6d6cf';
        ctx.fillText(text,0,0);
        ctx.restore();
      }
    }

    // Eine 256-px-Kachel wird aus den Originalpfaden neu gezeichnet, auch beim Vergrössern.
    const Cartography=L.GridLayer.extend({
      createTile(coords) {
        const z=coords.z, scale=2**(z-13);
        const col=Math.floor(coords.x/scale), row=Math.floor(coords.y/scale);
        const layer=tiles[col+'/'+row];
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=512;
        const ctx=canvas.getContext('2d');
        ctx.scale(2,2);
        ctx.fillStyle='#1c312b';
        ctx.fillRect(0,0,256,256);
        if(!layer) return canvas;
        const unit=256*scale/extent;
        ctx.save();
        ctx.translate((col*scale-coords.x)*256,(row*scale-coords.y)*256);
        ctx.scale(unit,unit);
        ctx.lineJoin='round';
        ctx.lineCap='round';
        const path=type=>{
          if(typeof layer[type]==='string') layer[type]=new Path2D(layer[type]);
          return layer[type];
        };
        const fill=(type,color)=>{
          if(!layer[type])return;
          ctx.fillStyle=color;
          ctx.fill(path(type));
        };
        const line=(type,color,width)=>{
          if(!layer[type])return;
          ctx.lineWidth=width/unit;
          ctx.strokeStyle=color;
          ctx.stroke(path(type));
        };
        const factor=1.28**(z-14);
        fill('forest','#102820');
        fill('urban','#2a3d36');
        fill('park','#274636');
        fill('water','#123c48');
        line('stream','#28606c',.8*factor);
        line('river','#377584',1.8*factor);
        if(z>=15) {
          fill('building','#42564d');
          line('building','#597166',.48);
          line('path','#40574b',.65*factor);
        }
        line('track','#3f584e',.9*factor);
        line('minor','#536b60',1.25*factor);
        line('tertiary','#71897c',1.9*factor);
        line('rail','#14251f',1.5*factor);
        ctx.setLineDash([3/unit,4/unit]);
        line('rail','#87978d',.7*factor);
        line('tunnel','#809388',1.6*factor);
        ctx.setLineDash([]);
        line('primary','#172a22',3.6*factor);
        line('primary','#91a89a',2.1*factor);
        line('ramp','#99ab81',1.65*factor);
        line('motorway','#13291e',4.8*factor);
        line('motorway','#b2c792',2.9*factor);
        ctx.restore();
        ctx.lineJoin='round';
        drawNames(ctx,(coords.x-origin.x*scale)*256,(coords.y-origin.y*scale)*256,z);
        return canvas;
      }
    });

    await document.fonts.ready;
    panel.hidden=false;
    map=L.map(panel,{
      minZoom:13,maxZoom:19,zoomSnap:.5,zoomDelta:1,zoomControl:false,scrollWheelZoom:false,
      maxBounds:bounds,maxBoundsViscosity:1,attributionControl:false,zoomAnimation:!motion.matches,
      markerZoomAnimation:!motion.matches,fadeAnimation:false
    }).setView(point,home);
    L.control.zoom({zoomInTitle:'Vergrössern',zoomOutTitle:'Verkleinern'}).addTo(map);
    new Cartography({bounds,noWrap:true,keepBuffer:1}).addTo(map);
    const marker=L.marker(point,{
      title:'Thermobohr AG · Bösch 81',alt:'Thermobohr AG, Hünenberg',
      icon:L.divIcon({className:'office-marker',iconSize:[34,34],iconAnchor:[17,17],popupAnchor:[0,-16],
        html:'<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2.8" fill="currentColor"/></svg>'})
    }).addTo(map);
    const markerNode=marker.getElement();
    markerNode.setAttribute('aria-label','Adresse von Thermobohr AG anzeigen');
    markerNode.setAttribute('aria-expanded','false');
    const popup=document.createElement('div');
    const title=document.createElement('strong');
    title.textContent='Thermobohr AG';
    const address=document.createElement('span');
    address.textContent='Bösch 81 · 6331 Hünenberg';
    const link=document.createElement('a');
    link.href=fallback.href;
    link.target='_blank';link.rel='noopener noreferrer';
    link.textContent='In Google Maps öffnen ↗';
    popup.append(title,address,link);
    marker.bindPopup(popup,{minWidth:182,maxWidth:212,closeButton:true,autoPanPadding:L.point(15,20)});
    marker.bindTooltip('Thermobohr AG',{permanent:true,interactive:true,direction:'right',offset:[21,0],className:'office-label'});
    marker.getTooltip().on('click', event=>{
      L.DomEvent.stopPropagation(event);
      marker.openPopup();
    });
    marker.on('popupopen',()=>{marker.closeTooltip();markerNode.setAttribute('aria-expanded','true')});
    marker.on('popupclose',()=>{marker.openTooltip();markerNode.setAttribute('aria-expanded','false')});
    reset.addEventListener('click',()=>{
      map.closePopup();
      map.setView(point,home,{animate:!motion.matches});
    });
    const observer=new ResizeObserver(()=>map.invalidateSize({pan:true,animate:false}));
    observer.observe(panel);
    fallback.hidden=true;
    reset.hidden=false;
    box.classList.add('is-ready');
  } catch (error) {
    map?.remove();
    panel.hidden=true;
    fallback.hidden=false;
    console.warn('Standortkarte als Bild',error);
  }
})();

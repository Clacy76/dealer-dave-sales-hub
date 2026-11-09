import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CameraOff } from 'lucide-react';

export function CarScanner({onScan}:{onScan:(s:string)=>void}) {
  const video=useRef<HTMLVideoElement>(null);const callback=useRef(onScan);callback.current=onScan;
  const [error,setError]=useState('');
  useEffect(()=>{
    let cancelled=false;let stream:MediaStream|null=null;let stop:(()=>void)|undefined;
    async function start(){try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera scanning requires a supported browser and a secure connection.');
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(cancelled){stream.getTracks().forEach(t=>t.stop());return;}
      const {BrowserMultiFormatReader}=await import('@zxing/browser');
      if(cancelled||!video.current){stream.getTracks().forEach(t=>t.stop());return;}
      const reader=new BrowserMultiFormatReader();
      const controls=await reader.decodeFromStream(stream,video.current,(result,_err,controls)=>{if(result&&!cancelled){controls.stop();stream?.getTracks().forEach(t=>t.stop());callback.current(result.getText());}});
      stop=()=>controls.stop();if(cancelled)stop();
    }catch(e){stream?.getTracks().forEach(t=>t.stop());if(!cancelled)setError(e instanceof DOMException&&e.name==='NotAllowedError'?'Camera permission was denied. Use manual VIN entry or upload a photo.':e instanceof DOMException&&e.name==='NotFoundError'?'No camera was found. Use manual VIN entry or upload a photo.':e instanceof Error?`${e.message} Use manual VIN entry or upload a photo.`:'Camera could not start. Use manual entry or upload.');}}
    void start();return()=>{cancelled=true;stop?.();stream?.getTracks().forEach(t=>t.stop());};
  },[]);
  return <div className="space-y-3"><video ref={video} muted playsInline className="aspect-[4/3] w-full rounded-md bg-muted object-cover" aria-label="QR and VIN camera preview"/>{error?<p role="alert" className="text-sm text-destructive">{error}</p>:<p className="text-sm text-muted-foreground">Scanning QR codes and VIN barcodes…</p>}<Button variant="outline" onClick={()=>onScan('')}><CameraOff/>Stop camera</Button></div>;
}
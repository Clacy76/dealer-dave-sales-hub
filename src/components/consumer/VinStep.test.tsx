import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { specificationsFromVpic } from '@/lib/vehicles/specifications';
import { VinStep } from './VinStep';
const mock = vi.hoisted(() => ({decode: vi.fn(), ocr: vi.fn()}));
vi.mock('@tanstack/react-start', () => ({useServerFn: (fn: unknown) => fn}));
vi.mock('@/lib/consumer/vin.functions', () => ({decodeVehicleVin: mock.decode}));
vi.mock('@/lib/consumer/trade-in.functions', () => ({readVinPhoto: mock.ocr}));
vi.mock('@/components/assistant/useDictation', () => ({useDictation: () => ({supported: false})}));
vi.mock('./CarScanner', () => ({CarScanner: ({onScan, onPhoto}: {onScan: (s:string, source?: 'barcode'|'ocr')=>void; onPhoto?: (image:string)=>Promise<string|null>}) => <><button onClick={() => {onScan('1HGCM82633A004352');}}>Capture fixture</button>{onPhoto && <button onClick={() => void onPhoto('data:image/jpeg;base64,Y2FwdHVyZWQ=').then(v => {if(v)onScan(v, 'ocr');})}>Read captured fixture</button>}</>}));
const car = {vin:'1HGCM82633A004352',year:'2003',make:'Honda',model:'Accord',trim:'EX-V6',body:'Coupe',engine:'3.0L',warnings:[],complete:true};
beforeEach(() => {localStorage.clear(); mock.decode.mockReset();}); afterEach(cleanup);
it('dealer scan automatically looks up once and displays vehicle before final save', async () => {
 mock.decode.mockResolvedValue({vehicle:car,error:null}); const done=vi.fn(); render(<VinStep autoLookup signedIn startLabel="Confirm final vehicle" onDone={done}/>);
 fireEvent.click(screen.getByRole('button',{name:'Start Scan'})); fireEvent.click(screen.getByText('Capture fixture'));
 await screen.findByRole('heading',{name:'2003 Honda Accord EX-V6'}); expect(mock.decode).toHaveBeenCalledOnce(); expect(mock.decode).toHaveBeenCalledWith({data:{vin:car.vin}}); expect(done).not.toHaveBeenCalled();
});
it('manual edit invalidates a slow response instead of overwriting new input', async () => {
 let finish: ((r: unknown)=>void)|undefined;mock.decode.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 render(<VinStep autoLookup signedIn startLabel="Confirm final vehicle" onDone={vi.fn()}/>);fireEvent.click(screen.getByRole('button',{name:'Start Scan'}));fireEvent.click(screen.getByText('Capture fixture'));
 fireEvent.change(screen.getByRole('textbox',{name:'VIN'}),{target:{value:'WVWZZZ1JZXW000001'}});
 await act(async()=>{finish?.({vehicle:car,error:null});}); expect(screen.getByRole('textbox',{name:'VIN'})).toHaveValue('WVWZZZ1JZXW000001');expect(screen.queryByRole('heading',{name:'2003 Honda Accord EX-V6'})).toBeNull();
});
it('lookup failure keeps VIN and editable fields with retry', async () => {
 mock.decode.mockResolvedValue({vehicle:null,error:{kind:'unavailable',message:'Lookup temporarily unavailable'}});
 render(<VinStep autoLookup signedIn startLabel="Confirm final vehicle" onDone={vi.fn()}/>);fireEvent.click(screen.getByRole('button',{name:'Start Scan'}));fireEvent.click(screen.getByText('Capture fixture'));
 await screen.findByRole('alert'); expect(screen.getByRole('textbox',{name:'VIN'})).toHaveValue(car.vin);expect(screen.getByRole('button',{name:'Retry'})).toBeEnabled();
 mock.decode.mockResolvedValue({vehicle:car,error:null});fireEvent.click(screen.getByRole('button',{name:'Retry'}));await screen.findByRole('heading',{name:'2003 Honda Accord EX-V6'});expect(mock.decode).toHaveBeenCalledTimes(2);
});
it('shopper flow still requires VIN confirmation before lookup', async()=>{
 render(<VinStep signedIn startLabel="Continue" onDone={vi.fn()}/>);fireEvent.click(screen.getByRole('button',{name:'Start Scan'}));fireEvent.click(screen.getByText('Capture fixture'));await screen.findByRole('heading',{name:'Check the VIN'});expect(mock.decode).not.toHaveBeenCalled();
});
it('shutter photo uses the existing OCR reader and dealer lookup without a second confirmation tap', async()=>{
 mock.ocr.mockResolvedValue({vin:car.vin,error:null});mock.decode.mockResolvedValue({vehicle:car,error:null});
 render(<VinStep autoLookup signedIn startLabel="Confirm final vehicle" onDone={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'Start Scan'}));fireEvent.click(screen.getByRole('button',{name:'Read captured fixture'}));
 await screen.findByRole('heading',{name:'2003 Honda Accord EX-V6'});
 expect(mock.ocr).toHaveBeenCalledWith({data:{image:'data:image/jpeg;base64,Y2FwdHVyZWQ='}});expect(mock.decode).toHaveBeenCalledOnce();
});

it('preserves plate OCR capture and requires review before handing sourced specs to the next inspection screen',async()=>{
 const specifications=specificationsFromVpic({ModelYear:'2003',Make:'HONDA',Model:'Accord',Seats:'5',DriveType:'FWD'},car.vin);
 mock.ocr.mockResolvedValue({vin:car.vin,error:null});mock.decode.mockResolvedValue({vehicle:{...car,specifications},error:null});
 vi.stubGlobal('createImageBitmap',vi.fn(async()=>({width:100,height:100,close:()=>{}})));vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:()=>{}} as unknown as CanvasRenderingContext2D);vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue('data:image/jpeg;base64,YQ==');
 const done=vi.fn();render(<VinStep signedIn startLabel="Continue with reviewed VIN" onDone={done}/>);
 fireEvent.change(screen.getByLabelText('VIN plate photo'),{target:{files:[new File(['fixture'],'plate.jpg',{type:'image/jpeg'})]}});
 await screen.findByRole('heading',{name:'Check the VIN'});expect(mock.decode).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'Confirm VIN & look up vehicle'}));await screen.findByRole('heading',{name:'2003 Honda Accord EX-V6'});
 fireEvent.click(screen.getByRole('button',{name:'Continue with reviewed VIN'}));expect(done).toHaveBeenCalledWith(expect.objectContaining({vin:car.vin,vinSource:'ocr',specifications}));vi.unstubAllGlobals();vi.restoreAllMocks();
});
it('partial replacement decode never inherits old trim or engine fields',async()=>{
 mock.decode.mockResolvedValue({vehicle:{...car,trim:'',engine:'',body:''},error:null});render(<VinStep autoLookup signedIn initial={{vin:car.vin,vinSource:'manual',trim:'Old optional trim',engine:'Old engine'}} startLabel="Continue" onDone={vi.fn()}/>);fireEvent.click(screen.getByRole('button',{name:'Confirm VIN & look up vehicle'}));await screen.findByRole('heading',{name:'2003 Honda Accord'});expect(screen.getByRole('textbox',{name:'Trim'})).toHaveValue('');expect(screen.getByRole('textbox',{name:'Engine'})).toHaveValue('');
});

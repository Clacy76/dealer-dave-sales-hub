import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { VinStep } from './VinStep';
const mock = vi.hoisted(() => ({decode: vi.fn(), ocr: vi.fn()}));
vi.mock('@tanstack/react-start', () => ({useServerFn: (fn: unknown) => fn}));
vi.mock('@/lib/consumer/vin.functions', () => ({decodeVehicleVin: mock.decode}));
vi.mock('@/lib/consumer/trade-in.functions', () => ({readVinPhoto: mock.ocr}));
vi.mock('@/components/assistant/useDictation', () => ({useDictation: () => ({supported: false})}));
vi.mock('./CarScanner', () => ({CarScanner: ({onScan}: {onScan: (s:string)=>void}) => <button onClick={() => {onScan('1HGCM82633A004352');}}>Capture fixture</button>}));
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

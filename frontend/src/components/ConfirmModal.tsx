import { Button } from '@/components/ui/button';
export type ConfirmState = { title: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void | Promise<void> } | null;
export default function ConfirmModal({ state, onClose }: { state: ConfirmState; onClose: () => void }) {
  if (!state) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-4">
        <h3 className="text-lg font-black text-gray-900">{state.title}</h3>
        <p className="text-sm text-gray-600 whitespace-pre-line break-words max-h-[50vh] overflow-y-auto">{state.message}</p>
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={onClose} className="rounded-xl">Annulla</Button>
          <Button onClick={async () => { await state.onConfirm(); onClose(); }}
            className={`rounded-xl text-white ${state.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#11355a] hover:bg-[#0c2642]'}`}>
            {state.confirmLabel || 'Conferma'}
          </Button>
        </div>
      </div>
    </div>
  );
}
export const STATUS_LABELS: Record<string,string> = { CONFIRMED:'Da assegnare', ASSIGNED:'Assegnata', COMPLETED:'Completata', CANCELLED:'Annullata', DRAFT:'Bozza' };
export const romeDate = (d: Date|string) => new Date(d).toLocaleDateString('en-CA',{timeZone:'Europe/Rome'});
export const romeTime = (d: Date|string) => new Date(d).toLocaleTimeString('it-IT',{timeZone:'Europe/Rome',hour:'2-digit',minute:'2-digit'});
export const routeLabel = (b:any) => `${b.origin?.name||b.originRaw||'—'} → ${b.destination?.name||b.destinationRaw||'—'}`;

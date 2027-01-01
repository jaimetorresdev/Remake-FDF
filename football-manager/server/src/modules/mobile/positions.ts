import { z } from 'zod';
import type { MatchBoard } from '@prisma/client';
import type { EnginePlayer } from '../simulation/engineClient';
import {findFormation,slotMacro,MODERN_ROLE_LABELS} from '../tactics/formations.catalog';
import {isDetailedPosition,macroOf} from '../players/detailedPositions';

export const assignments = z.array(z.object({
  playerId:z.number().int().positive(),role:z.string().max(40).nullable()
}).strict()).length(11);

export function layout(formation:string) {
  return findFormation(formation)?.slots.map(s=>({
    label:s.label, positions:s.positions, macro:slotMacro(s),
    roles:(s.roles??[]).map(key=>({key,label:MODERN_ROLE_LABELS[key]})),
  }))??[];
}

export function readBoard(board:MatchBoard|undefined,formation:string) {
  if(!board || board.formation!==formation) return null;
  try {return assignments.parse(JSON.parse(board.assignments))} catch {return null}
}

export function fits(formation:string,items:z.infer<typeof assignments>,xi:{id:number,keeper:boolean}[]) {
  const slots=layout(formation);
  return slots.length===11 && items.length===11 && new Set(items.map(x=>x.playerId)).size===11 &&
    items.every(({playerId,role},i)=>xi.some(p=>p.id===playerId&&p.keeper===(i===0)) &&
      (role===null||slots[i].roles.some(r=>r.key===role)));
}

// Los datos naturales siguen intactos. Solo se modifica la copia enviada al motor.
export function assignBoard(roster:EnginePlayer[],board:MatchBoard|undefined,formation:string) {
  const items=readBoard(board,formation);
  if(!items) return;
  const xi=roster.filter(p=>p.isStarter);
  if(!fits(formation,items,xi.map(p=>({id:Number(p.id),keeper:['POR','PO','GK'].includes(p.position.toUpperCase())})))) return;
  const slots=layout(formation);
  items.forEach(({playerId,role},i)=>{
    const p=xi.find(q=>Number(q.id)===playerId)!;
    const slot=slots[i];
    const natural=p.detailedPosition;
    const exact=isDetailedPosition(natural)&&slot.positions.includes(natural);
    const target=exact?natural:slot.positions[0];
    const roleEffects: Record<string, [keyof Pick<EnginePlayer,'passing'|'tackling'|'shooting'|'organization'|'unmarking'|'finishing'|'dribbling'|'goalkeeping'>,number][]> = {
      portero_libero:[['passing',4],['goalkeeping',-4]],
      lateral_invertido:[['organization',4],['dribbling',-4]],
      carrilero:[['dribbling',4],['tackling',-4]],
      central_salidor:[['passing',4],['tackling',-4]],
      pierna_cambiada:[['shooting',4],['passing',-4]],
      falso_9:[['organization',4],['finishing',-4]],
    };
    // Compensar el aumento con una cesión igual, incluso en los extremos 0/100.
    if(role) {
      const pair=roleEffects[role];
      if(pair) {
        const [bonus,malus]=pair;
        const amount=Math.max(0,Math.min(bonus[1],100-p[bonus[0]],p[malus[0]]));
        p[bonus[0]]+=amount; p[malus[0]]-=amount;
      }
    }
    p.assignedMismatch=i!==0 && (isDetailedPosition(natural) ? !exact : p.position!==macroOf(target));
    p.position=macroOf(target);
    p.detailedPosition=target;
    p.tacticalRole=role;
  });
}

"""Reproducible, dependency-free screening of the Python match engine."""
import argparse
import random
from itertools import product
from app.engine import simulate

FORMATIONS = ("4-4-2", "4-3-3", "3-5-2", "5-3-2", "4-2-3-1")
STYLES = {
    "neutral": (50, 50, 50, 50, 50),
    "presion": (65, 50, 85, 75, 65),
    "bloque": (35, 75, 30, 35, 45),
}
POSITIONS = {
    "4-4-2": (4,4,2), "4-3-3": (4,3,3), "3-5-2": (3,5,2),
    "5-3-2": (5,3,2), "4-2-3-1": (4,5,1)
}
def team(formation, style, level, seed, prefix):
    rng = random.Random(seed)
    d,m,f = POSITIONS[formation]
    positions = ["POR"] + ["DEF"]*d + ["MED"]*m + ["DEL"]*f
    specs = {"POR": ["goalkeeping","reflexes"], "DEF":["tackling"],
             "MED":["organization","passing"],"DEL":["shooting","finishing","unmarking"]}
    players=[]
    for i,pos in enumerate(positions):
        attrs={k:round(max(1,min(99,level + (7 if k in specs[pos] else -4)+rng.uniform(-5,5))),1)
               for k in ("passing","tackling","shooting","organization","unmarking","finishing","dribbling","fouls","goalkeeping","reflexes")}
        players.append(dict(id=f"{prefix}{i}",name=f"{prefix}{i}",position=pos,isStarter=True,
                            fitness=95,morale=75,experience=60,**attrs))
    return dict(players=players,tactic=dict(formation=formation,**dict(zip(
        ("construction","destruction","pressing","tempo","width"),STYLES[style]))))

def trial(a,b,n,level_a=75,level_b=75):
    wins=draws=goals=0
    for i in range(n):
        seed=104729+i
        teams=[team(*a,level_a,seed,"A"),team(*b,level_b,seed,"B")]
        for side in range(2):
            r=simulate(teams[side],teams[1-side],seed=seed)
            score=(r["homeGoals"],r["awayGoals"])
            a_score,b_score=score if side==0 else score[::-1]
            wins+=a_score>b_score
            draws+=a_score==b_score
            goals+=sum(score)
    total=2*n
    return (wins+0.5*draws)/total,goals/total,draws/total

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--seeds",type=int,default=80)
    args=parser.parse_args()
    if not 1<=args.seeds<=10000:parser.error("--seeds must be 1..10000")
    choices=list(product(FORMATIONS,STYLES))
    print("formation,style,score_share,goals_per_match,draw_rate")
    for a in choices:
        results=[trial(a,b,args.seeds) for b in choices]
        averages=[sum(row[k] for row in results)/len(results) for k in range(3)]
        print(f"{a[0]},{a[1]},"+ ",".join(f"{v:.4f}" for v in averages),flush=True)
    for diff in (0,5,10):
        vals=trial(("4-4-2","neutral"),("4-4-2","neutral"),args.seeds,75+diff,75)
        print(f"strength_delta={diff}: score_share={vals[0]:.4f}, goals={vals[1]:.4f}, draws={vals[2]:.4f}",flush=True)
    print(f"matches={len(choices)**2*args.seeds*2+3*args.seeds*2}")
if __name__=="__main__":main()

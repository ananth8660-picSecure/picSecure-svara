"""Lots of cheap negative speech (espeak-ng) in English, Hindi, Telugu, Tamil, Kannada, Marathi accents."""
import random, numpy as np, sys
sys.path.insert(0, __import__('os').path.dirname(__file__))
from synth import espeak, save
from wordfreq import top_n_list
TE='నేను నువ్వు మీరు ఏమి ఎక్కడ ఎప్పుడు ఎలా ఎందుకు ఇల్లు అమ్మ నాన్న అన్న అక్క తమ్ముడు చెల్లి స్నేహితుడు పని ఆఫీసు బడి పుస్తకం నీళ్లు అన్నం కూర పప్పు టీ కాఫీ బస్సు రైలు కారు బండి రోడ్డు ఊరు పట్టణం సినిమా పాట ఫోన్ డబ్బు సమయం రేపు ఈరోజు నిన్న ఉదయం సాయంత్రం రాత్రి వర్షం ఎండ చలి బాగుంది లేదు అవును సరే చాలా కొంచెం వెళ్ళు రా చూడు చెప్పు విను తిను తాగు పడుకో లే కూర్చో నడువు పరిగెత్తు ఆడు చదువు రాయి కొను అమ్ము ఇవ్వు తీసుకో పెట్టు తెరువు మూయి ఆపు మొదలుపెట్టు మర్చిపో గుర్తుంచుకో ప్రేమ కోపం సంతోషం బాధ భయం ఆకలి దాహం నిద్ర పెళ్లి పండుగ దేవుడు గుడి మార్కెట్ దుకాణం ధర ఎంత ఎవరు ఇక్కడ అక్కడ పైన కింద లోపల బయట దగ్గర దూరం కొత్త పాత పెద్ద చిన్న మంచి చెడ్డ తెలుపు నలుపు ఎరుపు పచ్చ స్వరం సారా సరదా సరళ సరస్వతి శరత్ సూర్య శివ'.split()
LANGS={'en-in':top_n_list('en',4000),'en-gb':top_n_list('en',4000),'en-us':top_n_list('en',4000),'hi':top_n_list('hi',3000),'ta':top_n_list('ta',3000),'te':TE,'kn':TE,'mr':top_n_list('hi',3000)}
r=random.Random(int(sys.argv[2]) if len(sys.argv)>2 else 5)
clips=[];meta=[]
n=int(sys.argv[1]) if len(sys.argv)>1 else 3000
for i in range(n):
    v=r.choice(list(LANGS)); words=LANGS[v]
    txt=' '.join(r.choice(words) for _ in range(r.randint(3,10)))
    var=r.choice(['','+m1','+m2','+m3','+m4','+m7','+f1','+f2','+f3','+f4'])
    try: a=espeak(txt,v+var,r.randint(120,200),r.randint(20,80))
    except Exception: continue
    if len(a)>4000: clips.append(a); meta.append(('espeak',txt,v+var))
save('espeakspeech_0',clips,meta); print('espeak speech',len(clips),sum(len(c) for c in clips)/16000/60,'min')

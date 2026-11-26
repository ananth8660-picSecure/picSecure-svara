"""Synthesise training audio for the "Hey Svara" wake model (16 kHz int16). Outputs data/<kind>_<part>.npz."""
import sys, json, random, subprocess, io, wave, numpy as np
from multiprocessing import Pool
from piper import PiperVoice, SynthesisConfig
V=__import__('os').environ.get('WAKE_VOICE','wake-data/voices/en-us-libritts-high.onnx')
OUT=__import__('os').environ.get('WAKE_DATA','wake-data/')
POS_IPA=['hˈeɪ svˈɑːɹə','hˈeɪ swˈɑːɹə','hˈeɪ sʋˈʌɾaː','hˈeɪ swˈʌɾa','hˈeɪ sʋəɾˈaː','hˈaɪ svˈɑːɾə','hˈe sʋˈaɾa','hˈeɪ swˈɑːɾɑː',
         'hˈeɪ, svˈɑːɹə','hˈeɪ, sʋˈʌɾaː','hˈeɪ swəɾˈɑː','hˈeɪ sʋˈaːɾa']
NEG_IPA=['hˈeɪ sˈɑːɾɑː','hˈeɪ ʃˈɪʋa','hˈeɪ sˈʊɾja','hˈeɪ swˈaːti','hˈeɪ ʃʋˈeːta','hˈeɪ sˈeːʋa','hˈeɪ sˈʌɾʋa','hˈeɪ sˈɪɾi','hˈeɪ zˈɑːɾə','hˈeɪ səhˈɑːɾə',
         'hˈeɪ sˈɑːɾə','hˈeɪ svˈɛtə','hˈeɪ sˈuːɾa','hˈeɪ ʃˈaːɾa','hˈeɪ ʋˈaːɾa','hˈeɪ sˈɑːɹi','hˈeɪ sˈʌmɾa','hˈe sˈaɾa','hˈeɪ sˈɑːbɾə','hˈeɪ sˈɔːɹə']
NEG_TEXT=['hey sarah','hey sara','hey siri','hey sahara','hey zara','hey shiva','hey swati','hey sweta','hey sir','hey sorry','hey there','hey sweater',
          'hey seva','hey surya','hey sabra','hey cobra','hey vera','hey tara','hey laura','okay google','alexa','hey jarvis','hey google','say sara',
          'the sauna','hey sierra','hey santa','hey sofa','hey soda','hey star','hey sister','hey sweetheart','a sweater','hey cerebra','hey zebra',
          'hey samantha','hey suva','hey sera','hey sarvar','hey swiper','hey swirl','hey service','hey sorrow','hey severa',"he's far",'they swore a',
          'hey swear a','hey sabrina','hey there sara','yes sarah','hey bro','hello','hi there','hey','okay','swear','sauna','sahara desert']
def speakers(n,seed): r=random.Random(seed); return [r.randrange(904) for _ in range(n)]
def resample(a,sr):
    n=int(len(a)*16000/sr); return np.interp(np.linspace(0,len(a)-1,n),np.arange(len(a)),a.astype(np.float64))
VOICE=None
def piper_job(job):
    global VOICE
    if VOICE is None: VOICE=PiperVoice.load(V)
    kind,payload,spk,ls,ns,nw,seed=job
    cfg=SynthesisConfig(speaker_id=spk,length_scale=ls,noise_scale=ns,noise_w_scale=nw)
    try:
        if kind=='ipa':
            ids=VOICE.phonemes_to_ids(list(payload)); a=VOICE.phoneme_ids_to_audio(ids,cfg)
            a=np.asarray(a); a=(a*32767).astype(np.int16) if a.dtype!=np.int16 else a
        else:
            a=np.concatenate([c.audio_int16_array for c in VOICE.synthesize(payload,syn_config=cfg)])
    except Exception as e:
        return None
    return resample(a,22050).astype(np.int16)
def espeak(text,voice,speed,pitch):
    raw=subprocess.run(['espeak-ng','-v',voice,'-s',str(speed),'-p',str(pitch),'--stdout',text],capture_output=True).stdout
    w=wave.open(io.BytesIO(raw)); sr=w.getframerate(); a=np.frombuffer(w.readframes(w.getnframes()),np.int16)
    return resample(a,sr).astype(np.int16)
def save(name,clips,meta):
    np.savez_compressed(OUT+name+'.npz',audio=np.array(clips,dtype=object),meta=np.array(meta,dtype=object),allow_pickle=True)
def run(name,jobs):
    with Pool(2) as p: res=p.map(piper_job,jobs,chunksize=8)
    clips=[];meta=[]
    for j,a in zip(jobs,res):
        if a is not None and len(a)>1600: clips.append(a); meta.append((j[0],j[1],j[2]))
    save(name,clips,meta); print(name,len(clips),flush=True)
def jitter(r): return round(r.uniform(0.75,1.3),2),round(r.uniform(0.4,0.9),2),round(r.uniform(0.5,1.0),2)
if __name__=='__main__':
    what=sys.argv[1]; r=random.Random(hash(what)%10000)
    if what=='pos':
        for part in range(6):
            jobs=[('ipa',POS_IPA[r.randrange(len(POS_IPA))],s,*jitter(r),part) for s in range(part*151,min(904,(part+1)*151))]
            jobs+=[('text',r.choice(['Hey Svara.','Hey Swara.','Hey, Svara!','Hey Swara!']),s,*jitter(r),part) for s in range(part*151,min(904,(part+1)*151))]
            jobs+=[('ipa',POS_IPA[r.randrange(len(POS_IPA))],r.randrange(904),*jitter(r),part) for _ in range(300)]
            run(f'pos_{part}',jobs)
    elif what=='pos2':   # the name alone, like "Alexa": "Svara", "OK Svara", "Hi Svara"
        ALONE=['svˈɑːɹə','swˈɑːɹə','sʋˈʌɾaː','swˈʌɾa','sʋəɾˈaː','sʋˈaɾa','swˈɑːɾɑː','swəɾˈɑː','sʋˈaːɾa','ˈoʊkeɪ svˈɑːɹə','ˈoʊkeɪ sʋˈʌɾaː','hˈaɪ sʋˈaɾa']
        for part in range(3):
            jobs=[('ipa',ALONE[r.randrange(len(ALONE))],s,*jitter(r),part) for s in range(part*301,min(904,(part+1)*301))]
            jobs+=[('text',r.choice(['Svara.','Swara.','Svara!','Swara?','Okay Svara.','Hi Swara.']),s,*jitter(r),part) for s in range(part*301,min(904,(part+1)*301))]
            run(f'pos2_{part}',jobs)
    elif what=='conf2':
        ONE=['Sarah.','Sara.','Zara.','Swear.','Sahara.','Sierra.','Sorry.','Swarm.','Severa.','Shara.','Vara.','Tara.','Sweater.','Suave.','Sauna.','Sura.','Sera.','Sabra.','Sutra.','Swirl.','Sofa.','Soda.','Sweta.','Swati.','Shiva.','Surya.','Siri.','Alexa.','Sundara.','Saree.','Sawari.','Swami.','Swiggy.','Savari.','Sarva.','Svaram.','Swaraj.','Swarna.','Sorrow.','Sirrah.']
        IPA=['sˈɑːɾɑː','swˈaːmi','sʋˈaɾam','sʋaːɾˈiː','sˈʊndəɾa','swˈaɾaːdʒ','sʋˈaɾna','sˈaʋaɾi','ʃˈaːɾa','sˈʌɾʋa']
        for part in range(2):
            jobs=[('text',r.choice(ONE),r.randrange(904),*jitter(r),part) for _ in range(350)]
            jobs+=[('ipa',r.choice(IPA),r.randrange(904),*jitter(r),part) for _ in range(150)]
            run(f'conf2_{part}',jobs)
    elif what=='conf3':   # words that sound like "Svara" said in India: savaari, swarna, swaram, swami ... (hard negatives)
        ONE=['Savaari.','Sawari.','Swari.','Suvari.','Savari!','Swarna.','Swaram.','Swargam.','Swami.','Swaraj.','Sarva.','Sarvam.','Sare.','Sorry.',
             'Sundari.','Swatantra.','Sravya.','Swathi.','Sarala.','Sarada.','Savaari ki chalo.','Auto savaari.','Ek savaari.','Savaari aayi.',
             'Swarna latha.','Swaram bagundi.','Swargam la undi.','Swami ji.','Sarle.','Svarna.','Sowari.','Sarvari.','Shravya.','Sahara.']
        IPA=['sʋaːɾˈiː','sˈaʋaːɾiː','sʋˈaːɾi','sʋaɾˈiː','səʋˈaːɾi','sʋˈaɾna','sʋˈaɾnam','sʋˈaɾam','sʋˈaɾɡam','swˈaːmi','swˈaɾaːdʒ','sˈaɾʋa',
             'sˈaːɾe','sˈaɾle','sˈaɾʋaɾi','ʃɾˈaʋja','sˈaɾala','sˈaːɾada','swˈaːti','sʋˈaːɾiː ɡˈaːɖi','sʋaːɾˈiː tʃˈaːhije']
        for part in range(4):   # parts 0-2: training voices (< 860); part 3: held-out voices (>= 860)
            spk=(lambda: r.randrange(860)) if part<3 else (lambda: r.randrange(860,904))
            jobs=[('text',r.choice(ONE),spk(),*jitter(r),part) for _ in range(330)]
            jobs+=[('ipa',r.choice(IPA),spk(),*jitter(r),part) for _ in range(270)]
            run(f'conf3_{part}',jobs)
        neg_t={'hi':['सवारी','स्वारी','सवारी चाहिए','एक सवारी','स्वर्ण','स्वराज','स्वामी','सर्व','सारी','स्वाति'],
               'te':['సవారీ','స్వారీ','స్వర్ణ','స్వరం','స్వర్గం','స్వామి','సర్లే','సరే','సర్వం','సావిత్రి','స్వాతి'],
               'en-in':['savaari','sawari','swarna','swaram','swami','swaraj','sarva','sorry','swathi']}
        clips=[];meta=[]
        for i in range(900):
            v=r.choice(list(neg_t)); t=r.choice(neg_t[v]); var=r.choice(['','+m1','+m3','+f2','+f3','+f4','+m7'])
            try: a=espeak(t,v+var,r.randint(120,190),r.randint(25,75))
            except Exception: continue
            if len(a)>1600: clips.append(a); meta.append(('espeak',t,v+var))
        save('espeak_neg3',clips,meta); print('espeak neg3',len(clips),flush=True)
    elif what=='conf':
        for part in range(5):
            jobs=[('ipa',NEG_IPA[r.randrange(len(NEG_IPA))],r.randrange(904),*jitter(r),part) for _ in range(300)]
            jobs+=[('text',r.choice(NEG_TEXT).capitalize()+'.',r.randrange(904),*jitter(r),part) for _ in range(400)]
            run(f'conf_{part}',jobs)
    elif what in ('speech','speech2'):
        from wordfreq import top_n_list
        W=top_n_list('en',5000)
        extra=['what is the time','call amma','set an alarm for six','play some music','naaku oka song pettu','ela unnav','em chestunnav','kya haal hai',
               'weather ela undi','open whatsapp','send a message to ravi','turn on the flashlight','sarle','avunu','ledu','chala bagundi','thank you so much']
        for part in (range(6) if what=='speech' else range(3,6)):
            jobs=[]
            for _ in range(450):
                if r.random()<0.25: txt=r.choice(extra)+'. '+' '.join(r.choice(W) for _ in range(r.randint(2,6)))
                else: txt=' '.join(r.choice(W) for _ in range(r.randint(4,11)))
                jobs.append(('text',txt.capitalize()+'.',r.randrange(904),*jitter(r),part))
            run(f'speech_{part}',jobs)
    elif what=='espeak':
        pos_t={'en-in':['hey svara','hey swara','hey svaaraa'],'en-gb':['hey svara','hey swara'],'en-us':['hey swara'],'hi':['हे स्वरा','हे स्वर','है स्वरा'],
               'te':['హే స్వర','హే స్వరా'],'mr':['हे स्वरा'],'kn':['ಹೇ ಸ್ವರ'],'ta':['ஹே ஸ்வரா']}
        neg_t={'en-in':['hey sarah','hey siri','hey sahara','hey shiva','hey swati','hey sweta','what is the time now','call my mother','hey surya','hey zara','sweater'],
               'hi':['हे सारा','अरे भाई','क्या हाल है','समय क्या है','हे शिवा','स्वर बहुत अच्छा है','हे सूर्या'],
               'te':['హే సారా','ఏం చేస్తున్నావ్','సమయం ఎంత','అమ్మకు కాల్ చెయ్యి','హే శివ','నీ స్వరం బాగుంది','హే సూర్య','ఎలా ఉన్నావు']}
        for kind,table,n in (('pos',pos_t,700),('neg',neg_t,700)):
            clips=[];meta=[]
            vs=list(table)
            for i in range(n):
                v=r.choice(vs); t=r.choice(table[v]); var=r.choice(['','+m1','+m3','+f2','+f3','+f4','+m7'])
                try: a=espeak(t,v+var,r.randint(120,190),r.randint(25,75))
                except Exception: continue
                if len(a)>1600: clips.append(a); meta.append(('espeak',t,v+var))
            save(f'espeak_{kind}',clips,meta); print('espeak',kind,len(clips),flush=True)

# Draai dit in de map testtools
import json,re,os,sys,difflib,subprocess,warnings,sherpa_onnx,numpy as np,soundfile as sf
warnings.filterwarnings('ignore')
from piper import PiperVoice, SynthesisConfig
from scipy.signal import resample_poly
ONES='nul een twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien'.split()
TENS={2:'twintig',3:'dertig',4:'veertig',5:'vijftig',6:'zestig',7:'zeventig',8:'tachtig',9:'negentig'}
def two(n):
    if n<20: return ONES[n]
    t,o=divmod(n,10); return TENS[t] if not o else ONES[o]+('ën' if ONES[o].endswith('e') else 'en')+TENS[t]
def year(m):
    a,b=divmod(int(m.group()),100)
    return 'tweeduizend '+(two(b) if b else '') if a==20 else two(a)+'honderd '+two(b)
def norm(t):
    t=re.sub(r'\b(1[5-9]|20)\d\d\b',year,t)
    t=t.replace('×',' keer ').replace('+',' plus ').replace('=',' is ').replace('–',',').replace('"','').replace('(',', ').replace(')',',').replace('…','.')
    return re.sub(r'\s+',' ',t).strip()
out='../public/media/stem'; os.makedirs(out,exist_ok=True)
V=PiperVoice.load('vits-piper-nl_NL-pim-medium/nl_NL-pim-medium.onnx')
w='sherpa-onnx-whisper-small/small-'
R=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=w+'encoder.int8.onnx',decoder=w+'decoder.int8.onnx',tokens=w+'tokens.txt',language='nl',num_threads=2)
n=lambda s:re.sub(r'[^a-z0-9 ]','',s.lower())
L=json.load(open('lines.json')); D={}; low=[]
np.random.seed(1)
for x in L:
    t=norm(x['t']); best=(-1,None,'')
    for _ in range(3):
        c=list(V.synthesize(t,syn_config=SynthesisConfig(length_scale=.98,noise_scale=.6,noise_w_scale=.7))); sr=c[0].sample_rate
        gap=np.zeros(int(.22*sr),dtype=np.float32); a=np.concatenate([p for k in c for p in (k.audio_float_array,gap)])
        i=np.where(abs(a)>.01)[0]; a=a[max(0,i[0]-800):i[-1]+2500]
        s=R.create_stream(); s.accept_waveform(16000,resample_poly(a,16000,sr).astype(np.float32)); R.decode_stream(s)
        r=difflib.SequenceMatcher(None,n(t),n(s.result.text)).ratio()
        if r>best[0]: best=(r,a,s.result.text)
        if r>.93: break
    sf.write('/tmp/v.wav',best[1],sr)
    subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/v.wav','-af','highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,loudnorm=I=-15:TP=-1.5,aresample=44100','-b:a','80k','-ac','1',f"{out}/{x['k']}.mp3"],check=True)
    D[x['k']]=round(len(best[1])/sr,2)
    if best[0]<.88: low.append((round(best[0],2),t,best[2]))
json.dump(D,open('../src/content/voice.json','w'))
print(len(D),'opnames, gem',round(np.mean(list(D.values())),1),'s max',max(D.values()))
for l in sorted(low): print(l)

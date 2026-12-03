from collections import OrderedDict
import json
import sys
import traceback
import wave

from piper import PiperVoice, SynthesisConfig

MAX_CACHED_MODELS = 2
model_cache: OrderedDict[str, PiperVoice] = OrderedDict()


def get_voice(model_path: str, config_path: str) -> PiperVoice:
    voice = model_cache.get(model_path)
    if voice is not None:
        model_cache.move_to_end(model_path)
        return voice

    voice = PiperVoice.load(model_path, config_path=config_path)
    model_cache[model_path] = voice
    if len(model_cache) > MAX_CACHED_MODELS:
        model_cache.popitem(last=False)
    return voice


def main() -> None:
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    # Signal worker readiness
    print(json.dumps({"ready": True}), flush=True)

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            text = str(req["text"])
            model_path = str(req["modelPath"])
            config_path = str(req["configPath"])
            wav_path = str(req["wavPath"])
            length_scale = float(req.get("lengthScale", 1.0))
            speaker = req.get("speaker")
            speaker_id = int(speaker) if speaker is not None else None

            voice = get_voice(model_path, config_path)
            syn_cfg = SynthesisConfig(
                speaker_id=speaker_id,
                length_scale=length_scale,
            )
            with wave.open(wav_path, "wb") as wav_file:
                voice.synthesize_wav(text, wav_file, syn_config=syn_cfg)

            print(json.dumps({"id": req_id, "ok": True}), flush=True)
        except Exception as exc:
            print(
                json.dumps({"id": req_id, "ok": False, "error": str(exc) or traceback.format_exc()}),
                flush=True,
            )


if __name__ == "__main__":
    main()

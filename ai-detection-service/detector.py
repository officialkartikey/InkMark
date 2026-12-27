import os
from datetime import datetime, timezone

import torch
from dotenv import load_dotenv
from transformers import AutoConfig, AutoModel, AutoTokenizer, PreTrainedModel

from chunking import windows, weighted

load_dotenv()
MODEL = "desklib/ai-text-detector-v1.01"


REVISION = "5fdea974cd4287c61674951ec78803aa274e2fb7"


class Desklib(PreTrainedModel):
    config_class = AutoConfig

    def __init__(self, config):
        super().__init__(config)
        self.model = AutoModel.from_config(config)
        self.classifier = torch.nn.Linear(config.hidden_size, 1)
        self.init_weights()

    def forward(self, input_ids, attention_mask):
        hidden = self.model(input_ids, attention_mask=attention_mask)[0]
        weights = attention_mask.unsqueeze(-1).float()
        pooled = (hidden * weights).sum(1) / weights.sum(1).clamp_min(1e-9)
        return self.classifier(pooled)


class Detector:
    def __init__(self):
        if os.getenv("MODEL_ID", MODEL) != MODEL:
            raise ValueError("Expected MODEL_ID=" + MODEL)
        self.tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REVISION)
        self.net, info = Desklib.from_pretrained(
            MODEL, revision=REVISION,
            config=AutoConfig.from_pretrained(MODEL, revision=REVISION), output_loading_info=True
        )
        if any(info.get(k) for k in ("missing_keys", "unexpected_keys", "mismatched_keys", "error_msgs")):
            raise RuntimeError(info)
        self.net.eval()

    @torch.inference_mode()
    def analyze(self, text):
        tok = self.tokenizer
        ids = tok.encode(text, add_special_tokens=False, truncation=False, verbose=False)
        parts = []
        for segment in windows(ids, tok.num_special_tokens_to_add(pair=False)):
            inputs = torch.tensor([tok.build_inputs_with_special_tokens(segment)])
            logits = self.net(inputs, torch.ones_like(inputs))
            parts.append((len(segment), logits.sigmoid().item()))
        probability = weighted(parts)
        score = round(100 * probability, 2)
        return dict(aiScore=score, humanScore=round(100 - score, 2),
                    classification="Likely AI-generated" if probability >= 0.5 else "Likely human-written",
                    model=MODEL, totalChunks=len(parts), analyzedAt=datetime.now(timezone.utc),
                    chunks=[dict(index=i, tokenCount=n, aiScore=round(100 * p, 2))
                            for i, (n, p) in enumerate(parts, 1)])

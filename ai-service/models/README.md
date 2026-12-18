# Phase 5 container detector

Use [Ultralytics YOLO11n](https://huggingface.co/Ultralytics/YOLO11/tree/8b8ac7d1fae7468f85dbf89670dd66f41f485aab) trained on COCO. The model card declares AGPL-3.0. Review [Ultralytics licensing](https://www.ultralytics.com/license) before distribution or deployment.

From ai-service, download the unchanged 5,613,764-byte file and verify the upstream LFS SHA-256 before loading. Never load arbitrary PyTorch checkpoints.

```bash
curl -fL https://huggingface.co/Ultralytics/YOLO11/resolve/8b8ac7d1fae7468f85dbf89670dd66f41f485aab/yolo11n.pt -o models/yolo11n.pt.part &&
echo '0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1  models/yolo11n.pt.part' | sha256sum -c - &&
mv models/yolo11n.pt.part models/yolo11n.pt
```

Copy AI_MODEL_PATH, AI_MODEL_NAME and AI_MODEL_VERSION from .env.example into the private .env. Restart both servers. The loader checks the hash, detection task and supported COCO IDs. Only bottle (39) and cup (41) pass through. No can class or material inference. Historical rows retain their original model until an administrator reprocesses the photo.

## Selection evidence

The [Kendrick checkpoint](https://huggingface.co/kendrickfff/waste-classification-yolov8-ken/tree/0bf64a69712abcc9f80e4697a4fd90028a4ba74e) matched its published hash. The card describes a custom train/valid/test split without verifiable annotations. Embedded training arguments reference yolo11l.pt despite the YOLOv8n filename. IDs 0–11 match the card in order — battery, biological, brown-glass, cardboard, clothes, green-glass, metal, paper, plastic, shoes, trash, white-glass. Direct CPU inference yielded 13 battery boxes. The training failure mechanism is unknown.

[Alope YOLO11n](https://huggingface.co/Alope/trash-detection-yolo11n) uses Kaggle Trash Type Image Dataset and embeds glass, paper, plastic and trash. On garbage.png at 0.35 it returned nothing at 640 and one paper box at 320. COCO at 640 returned two bottles (0.3902 and 0.3677) through FastAPI.

Additional [TACO](https://github.com/pedropro/TACO) 640-pixel thumbnails at the same settings gave one bottle on image ID 0 (glass bottle), none on 2 (clear plastic bottle), one bottle on 3 (drink can) and none on 63 (disposable plastic cup). These smoke checks show missed detections and possible confusion. They do not measure accuracy.

Set AI_IMAGE_SIZE=896 in existing environments. At 640 the Express quality-85 WebP conversion produced zero detections. At 896 and the unchanged 0.35 threshold the PNG yielded five bottle boxes and the WebP yielded four through Express. The four TACO label counts stayed the same. This setting was selected on one local example and increases CPU work.

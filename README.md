# Visual Context Foundation Models: Monocular Depth Estimation & Zero-Shot Anomaly Detection

<p align="center">
  <a href="https://artyz1200-hub.github.io/depth-estimation-anomaly-detection/presentation/"><img src="docs/presentation/img/button.svg" alt="Open the presentation" height="56"></a>
</p>

<p align="center">
  <a href="https://artyz1200-hub.github.io/depth-estimation-anomaly-detection/presentation/"><img src="docs/presentation/cover.jpg" alt="A photo of a bottle with a cord inside. The squares that do not match good bottles stand up." width="820"></a>
</p>

<p align="center">
  <b>Inspect the Inspector</b>: an interactive talk about this project, about 8 minutes.<br>
  <sub>Product photo: MVTec AD, CC BY-NC-SA 4.0</sub>
</p>


This repository explores the practical deployment of state-of-the-art vision foundation models for downstream tasks without explicit supervised fine-tuning. The project is split into two major computer vision tracks:
1. **Monocular Depth Estimation** using `Depth-Anything-V2-Small` on the NYU-Depth-v2 dataset.
2. **Unsupervised Zero-Shot Anomaly Detection** using frozen `DINOv2-Small` patch embeddings on the MVTec-AD industrial dataset.

### Results at a glance

| Track | Result | Status |
| --- | --- | --- |
| Anomaly detection (MVTec-AD, 3 of 15 categories) | Mean image-level AUROC **0.9767** | Valid, see [limitations](#limitations) |
| Depth estimation (NYU-Depth-v2, 100 images) | AbsRel 1.4624 | **Not valid:** the model received black images, see [known issue](#known-issue-the-depth-model-received-black-images) |

"Zero-shot" here means that no defective examples and no fine-tuning are used. The method still needs 209 to 245 images of good products per category.

---

## 🌍 Potential Applications

These are areas where such models can be useful. None of them was tested in this repository.

### 1. Monocular Depth Estimation (`Depth-Anything-V2`)

* **Autonomous Driving & Robotics:** Serves as a fast, software-based alternative or redundant safety layer for expensive LiDAR sensors, assisting in real-time collision avoidance and obstacle distance estimation.
* **Augmented Reality (AR) & VR:** Enables instant 3D room mesh generation and depth occlusions on devices with standard RGB cameras, allowing virtual objects to blend realistically behind physical barriers.
* **Computational Photography:** Powers advanced smartphone portrait modes (bokeh/blur effects) and automated 3D image mapping by generating continuous, edge-accurate depth maps instantly.

### 2. Unsupervised Anomaly Detection (`DINOv2`)

* **Industrial Quality Control:** Automates manufacturing lines (textiles, consumer goods, semiconductors) to catch rare surface defects. Because the system requires *zero defect labels* to initialize, factories can deploy it immediately using only images of "perfect" products.
* **Infrastructure Monitoring:** Automatically analyzes drone or robotic footage of pipelines, bridges, or wind turbines to spot structural cracks, anomalies, or corrosion without manual screening.
* **Medical Diagnostic Assistance:** Flags rare anomalous patterns in X-rays, MRIs, or CT scans. It acts as a zero-shot triage tool, alerting radiologists to unusual tissue structures even when training data for that specific rare condition doesn't exist.


## 🛠️ Technical Implementation & Workflow

### 1. Monocular Depth Estimation (NYU-Depth-v2)
Monocular depth models predict distance from a single 2D image. Because 2D views lack explicit physical scale context, these models suffer from scale ambiguity. To evaluate them against true hardware sensor data, we apply **median scale alignment** to align unitless predictions with real-world physical values. 

#### Core Code Block: Scaled Inverse Depth Evaluation
```python
# Extracting predictions and resolving scale alignment
with torch.no_grad():
    outputs = depth_model(**inputs)

# Depth-Anything outputs inverse depth (disparity); we interpolate and invert it
predicted_inverse_depth = outputs.predicted_depth.unsqueeze(1)
upsampled_pred_inv = F.interpolate(
    predicted_inverse_depth,
    size=gt_depth.shape,
    mode="bicubic",
    align_corners=False
).squeeze().cpu().numpy()

# Convert inverse depth to metric-relative actual depth
pred_depth_np = 1.0 / (upsampled_pred_inv + 1e-8)

# Calculate error metric strictly on valid hardware sensor regions
valid_mask = gt_depth > 0
gt_valid = gt_depth[valid_mask]
pred_valid = pred_depth_np[valid_mask]

# Apply median scale alignment
s = np.median(gt_valid) / (np.median(pred_valid) + 1e-8)
aligned_pred_valid = pred_valid * s

# Relative Error
abs_rel = np.mean(np.abs(aligned_pred_valid - gt_valid) / gt_valid)

```

#### Execution Logs & Metrics

* **Computation Device:** CUDA (`Tesla T4` / Cloud GPU)
* **Dataset Split Used:** 100 validation images
* **Total Inference Time:** 2.3627 seconds
* **Runtime Per Image:** 0.0236 seconds (preliminary: measured without `torch.cuda.synchronize()`, so the real time can be longer)
* **Mean Absolute Relative Error (AbsRel):** 1.4624 (**not a measure of the model's quality**, see the known issue below)

#### Visual Output Analysis

![RGB input, predicted depth and sensor depth for five NYU-Depth-v2 images. All five inputs are black.](photos/image.png)


#### Known issue: the depth model received black images

The "RGB Input" column above is black, and this is not a plotting problem. The dataset stores colours as `float32` values from 0 to 1. The notebook converts them with `.astype(np.uint8)`, which rounds almost every value down to 0. In the saved figure the brightest input pixel is 1 out of 255.

This means:

* The smooth bright shape in the "Aligned Predicted Depth" column is what the model produces for an empty image. It does not describe the room.
* AbsRel 1.4624 is the error for black inputs. The real quality of `Depth-Anything-V2-Small` on this data has not been measured here yet.

The fix is to scale the colours before the conversion, in both the evaluation cell and the visualization cell:

```python
image_u8 = (image_np.transpose(1, 2, 0) * 255).clip(0, 255).round().astype(np.uint8)
image_pil = Image.fromarray(image_u8)
```

The notebook has not been changed or re-run with this fix, so the figure and the numbers above are still the original ones. A new evaluation should also align both scale and shift, because `Depth-Anything-V2` predicts relative inverse depth.

White areas in the "Hardware Ground Truth" column are pixels where the sensor has no reading.

---

### 2. Unsupervised Anomaly Detection (MVTec-AD)

Industrial defect detection typically suffers from a extreme lack of anomaly training samples. This pipeline addresses the bottleneck by utilizing a **Zero-Shot Memory Bank** approach with frozen `DINOv2` patch features. The model maps a distribution baseline using *strictly nominal (good) images* during training. Unseen test patches are evaluated by measuring the maximum nearest-neighbor distance against the nominal bank.

#### Core Code Block: Patch Embedding & Distance Scoring

```python
def extract_features(image_path):
    img = Image.open(image_path).convert("RGB")
    original_size = img.size[::-1]
    inputs = dino_processor(images=img, return_tensors="pt").to(device)

    with torch.no_grad():
        outputs = dino_model(**inputs)

    # Slice out [CLS] token to focus purely on spatial structural patches
    patch_tokens = outputs.last_hidden_state[:, 1:, :]
    patch_tokens = F.normalize(patch_tokens, p=2, dim=-1) # L2 Normalization

    grid_h = inputs['pixel_values'].shape[-2] // 14
    grid_w = inputs['pixel_values'].shape[-1] // 14
    return patch_tokens.squeeze(0), grid_h, grid_w, original_size

# Scoring matrix operations via PyTorch MM
similarity = torch.mm(test_features, memory_bank.T)
distances = 1 - similarity
min_patch_distances, _ = torch.min(distances, dim=1)

# Overall image anomaly score is dictated by the maximum localized defect distance
image_score = torch.max(min_patch_distances).item()

```

#### Evaluation Metrics by Category (AUROC)

| Category | Train Sample Count (Nominal) | Test Sample Count | Category Area Type | Image-Level AUROC |
| --- | --- | --- | --- | --- |
| **Leather** | 245 Images | 124 Images | Uniform Texture | **1.0000** |
| **Bottle** | 209 Images | 83 Images | Rigid Geometry | **1.0000** |
| **Transistor** | 213 Images | 100 Images | Complex Structure | **0.9300** |
| **Mean System Performance** | — | — | — | **0.9767** |

#### Defect Map Visualization


![Photo, distance heatmap and true defect mask for nine MVTec-AD test images](photos/image-1.png)

**How to read the heatmaps:** each map is scaled to its own minimum and maximum. Red marks the most unusual place in that image, not a defect, so good products also show some red. The decision uses the raw image score, not the colour.

In 5 of these 6 defective examples the hottest point lies inside the true defect mask. In the first transistor example it does not.

---

## 📈 Engineering Insights & Key Findings

1. **Self-Supervised Feature Robustness:** The frozen representations within `DINOv2` natively comprehend complex edge profiles, textures, and structural semantics without requiring a single negative (defective) sample during system initialization. On Leather (124 test images) and Bottle (83 test images) every defective image scored higher than every good one (`AUROC: 1.0000`).
2. **Impact of Structural Complexity on Anomaly Heatmaps:** The performance dip on the *Transistor* split (`0.9300`) may reflect the more complex scene. Because the transistor resides on a copper grid background with repetitive holes and changing shadow perspectives, small physical misalignments can change the local features and add noise to the distance heatmap. This explanation was not tested separately.
3. **Look at the Model's Input First:** The depth pipeline ran without a single error message and produced smooth, convincing maps from black images. Only the input column of the figure revealed the problem.

---

## Limitations

* **Three categories only.** MVTec-AD has 15 categories. Leather, Bottle and Transistor do not show how the method works on the other 12.
* **No confidence intervals.** The test sets have 83 to 124 images, and each result comes from one run.
* **Image-level score only.** AUROC measures how well good and defective images are separated. The accuracy of defect localization was not measured.
* **The edges are not inspected.** The `DINOv2` processor resizes the image to 256 pixels and keeps the central 224 x 224, about 77% of the area. The heatmap is then stretched over the full image, so it is slightly enlarged compared with the photo.
* **No decision threshold.** AUROC does not depend on a threshold. A real production line would have to choose one.

---


## 📁 Repository Contents

| Path | What it is |
| --- | --- |
| `visual_context_applications.ipynb` | Both experiments |
| `photos/` | Result figures |
| `docs/presentation/` | The interactive presentation. Open `index.html` in a browser, no internet needed |
| `scripts/build_presentation.py` | Collects the numbers and pictures for the presentation |
| `tests/test_presentation.py` | Checks that the presentation shows the numbers of the project |

---

## 🚀 How to Run

1. **Clone the repository:**
```bash
git clone https://github.com/artyz1200-hub/depth-estimation-anomaly-detection.git
cd depth-estimation-anomaly-detection

```

2. **Install the required dependencies:**
```bash
pip install -r requirements.txt

```


3. **Launch the environment:**
Make sure you have Jupyter installed, then run:
```bash
jupyter notebook

```


Open `visual_context_applications.ipynb` and execute the cells sequentially. (Note: Running on a **CUDA-enabled GPU** is highly recommended for faster feature extraction).

---

## 📄 Data, Models & Licenses

* **Code:** MIT, see [LICENSE](LICENSE).
* **[MVTec AD](https://www.mvtec.com/company/research/datasets/mvtec-ad):** Bergmann et al., CVPR 2019 and IJCV 2021. License: CC BY-NC-SA 4.0, non-commercial use only. The product photos in `photos/image-1.png` come from this dataset.
* **[NYU Depth V2](https://cs.nyu.edu/~fergus/datasets/nyu_depth_v2):** Silberman et al., ECCV 2012, loaded from the [`tanganke/nyuv2`](https://huggingface.co/datasets/tanganke/nyuv2) copy. Please check its terms before you reuse the data.
* **Models:** [`Depth-Anything-V2-Small`](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf) and [`DINOv2-Small`](https://huggingface.co/facebook/dinov2-small), both Apache 2.0.

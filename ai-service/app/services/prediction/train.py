import hashlib
import json
import sklearn
from sklearn.ensemble import RandomForestRegressor
from .dataset import DATA
from .preprocessing import samples, split
from .evaluation import evaluate
from .persistence import save


def train(rows):
    a, b, cutoff = split(samples(rows))
    columns = list(a.drop(columns=["origin", "end", "demo", "target"]))
    model = RandomForestRegressor(
        n_estimators=48, max_depth=12, min_samples_leaf=5, random_state=702, n_jobs=1
    )
    model.fit(a[columns], a.target)
    digest = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:12]
    metadata = dict(
        version=f"overflow-rf-v1-{digest}",
        trainingSource="SIMULATED",
        algorithm="RandomForestRegressor",
        sklearn=sklearn.__version__,
        cutoff=cutoff.isoformat(),
        trainSamples=len(a),
        metrics=evaluate(model, b, columns),
        features=columns,
    )
    return dict(metadata=metadata, model=model)


if __name__ == "__main__":
    bundle = train(json.loads(DATA.read_text()))
    save(bundle)
    print(json.dumps(bundle["metadata"], indent=2))

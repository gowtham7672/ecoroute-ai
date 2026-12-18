from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score
from .features import HORIZONS


def evaluate(model, test, columns):
    scores = {}
    for horizon in HORIZONS:
        part = test[test.horizon == horizon]
        y = part.target
        pred = model.predict(part[columns]).clip(part.fill.to_numpy(), 100)
        scores[str(horizon)] = dict(
            samples=len(y),
            mae=float(mean_absolute_error(y, pred)),
            rmse=float(root_mean_squared_error(y, pred)),
            r2=float(r2_score(y, pred)),
        )
    return scores

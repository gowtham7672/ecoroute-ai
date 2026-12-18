from time import perf_counter
from ortools.constraint_solver import pywrapcp, routing_enums_pb2
from .matrix import matrix
from .geometry import geometry
from .validation import validate


def solve(plan):
    stops, vehicles = plan.stops, plan.vehicles
    n, k = len(stops), len(vehicles)
    points = [*stops, plan.start, plan.end]
    d, t, source = matrix(points) if n and k else ([], [], "NONE")
    caps = [round(v.capacity * 1000) for v in vehicles]
    loads = [round(s.kg * 1000) for s in stops]
    allowed = []
    reasons = {}
    for i, s in enumerate(stops):
        options = [
            j for j, v in enumerate(vehicles) if s.allowed is None or v.id in s.allowed
        ]
        if not options:
            reasons[i] = "NO_ELIGIBLE_VEHICLE"
        elif loads[i] > max(caps[j] for j in options):
            reasons[i] = "EXCEEDS_CAPACITY"
        elif d[n][i] is None or d[i][n + 1] is None:
            reasons[i] = "UNREACHABLE"
        allowed.append([] if i in reasons else options)

    def length(indices, m):
        return (
            sum(m[a][b] for a, b in zip([n] + indices, indices + [n + 1]))
            if indices
            else 0
        )

    # First fit in request order with the same worker, road and capacity constraints.
    baseline = [[] for _ in vehicles]
    free = caps.copy()
    for i, options in enumerate(allowed):
        for j in options:
            if free[j] >= loads[i] and (
                not baseline[j] or d[baseline[j][-1]][i] is not None
            ):
                baseline[j].append(i)
                free[j] -= loads[i]
                break
    start = perf_counter()
    routes = [[] for _ in vehicles]
    solution = None
    if k and n:
        manager = pywrapcp.RoutingIndexManager(n + 2, k, [n] * k, [n + 1] * k)
        model = pywrapcp.RoutingModel(manager)
        node = manager.IndexToNode

        def cost(a, b):
            value = d[node(a)][node(b)]
            return value if value is not None else 10**14

        model.SetArcCostEvaluatorOfAllVehicles(model.RegisterTransitCallback(cost))
        demand = model.RegisterUnaryTransitCallback(
            lambda a: loads[node(a)] if node(a) < n else 0
        )
        model.AddDimensionWithVehicleCapacity(demand, 0, caps, True, "Load")
        for i, s in enumerate(stops):
            idx = manager.NodeToIndex(i)
            model.VehicleVar(idx).SetValues([-1, *allowed[i]])
            for h in range(n):
                if i != h and d[i][h] is None:
                    model.NextVar(idx).RemoveValue(manager.NodeToIndex(h))
            weight = {"LOW": 1, "MEDIUM": 2, "HIGH": 5, "CRITICAL": 400, "URGENT": 400}[
                s.priority
            ]
            model.AddDisjunction([idx], weight * 10**10 + round((s.score or 0) * 10**7))
        params = pywrapcp.DefaultRoutingSearchParameters()
        params.first_solution_strategy = (
            routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
        )
        params.time_limit.seconds = plan.seconds
        model.CloseModelWithParameters(params)
        seed = model.ReadAssignmentFromRoutes(baseline, True)
        solution = (
            model.SolveFromAssignmentWithParameters(seed, params)
            if seed
            else model.SolveWithParameters(params)
        )
        if solution:
            for j in range(k):
                index = solution.Value(model.NextVar(model.Start(j)))
                while not model.IsEnd(index):
                    routes[j].append(node(index))
                    index = solution.Value(model.NextVar(index))
    elapsed = round((perf_counter() - start) * 1000, 2)
    served = {i for route in routes for i in route}
    missed = sorted(set(range(n)) - served)
    validate(plan, routes, missed)
    result = []
    for j, indices in enumerate(routes):
        if not indices:
            continue
        kg = sum(loads[i] for i in indices) / 1000
        line, kind = geometry(
            [plan.start, *[stops[i] for i in indices], plan.end],
            source == "ROAD_NETWORK",
        )
        reference = sorted(indices)
        if any(d[a][b] is None for a, b in zip([n] + reference, reference + [n + 1])):
            reference = indices
        result.append(
            dict(
                referenceMetres=length(reference, d),
                vehicleId=vehicles[j].id,
                keys=[stops[i].key for i in indices],
                kg=kg,
                utilization=round(kg * 100 / vehicles[j].capacity, 2),
                metres=length(indices, d),
                durationSeconds=length(indices, t)
                + plan.serviceMinutes * 60 * len(indices),
                geometry=line,
                geometrySource=kind,
            )
        )
    total = sum(r["metres"] for r in result)
    valid = bool(served) and served == {i for route in baseline for i in route}
    base = sum(length(route, d) for route in baseline) if valid else None
    return dict(
        solverLimitSeconds=plan.seconds,
        status=(
            "EMPTY"
            if not n
            else "UNASSIGNED" if not served else "PARTIAL" if missed else "SOLVED"
        ),
        routes=result,
        source=source,
        solverMs=elapsed,
        metres=total,
        durationSeconds=sum(r["durationSeconds"] for r in result),
        kg=round(sum(r["kg"] for r in result), 3),
        baselineMetres=base,
        savedMetres=base - total if valid else None,
        unassigned=[
            dict(
                key=stops[i].key,
                reason=reasons.get(
                    i, "CAPACITY_OR_PRIORITY" if solution else "NO_SOLUTION"
                ),
            )
            for i in missed
        ],
    )

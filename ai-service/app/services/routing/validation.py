def validate(plan, routes, missed):
    seen = set()
    for j, indices in enumerate(routes):
        vehicle = plan.vehicles[j]
        total = 0
        for i in indices:
            s = plan.stops[i]
            if i in seen or (s.allowed is not None and vehicle.id not in s.allowed):
                raise ValueError("Invalid assignment")
            seen.add(i)
            total += round(s.kg * 1000)
        if total > round(vehicle.capacity * 1000):
            raise ValueError("Overload")
    if seen.intersection(missed) or seen.union(missed) != set(range(len(plan.stops))):
        raise ValueError("Invalid coverage")

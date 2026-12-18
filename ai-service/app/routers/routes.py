from fastapi import APIRouter, Depends
from app.security import service_auth
from app.services.routing.schemas import Plan
from app.services.routing.solver import solve
from app.config import settings

router = APIRouter(
    prefix="/api/v1/routes", tags=["Routes"], dependencies=[Depends(service_auth)]
)


@router.get("/health")
def health():
    return dict(
        ready=True,
        solver="OR-Tools",
        seconds=settings.route_solver_seconds,
        osrmConfigured=bool(settings.osrm_base_url),
    )


@router.post("/optimize")
def optimize(plan: Plan):
    return solve(plan)

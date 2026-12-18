def assess(objects, location):
    count = len(objects)
    accumulation = count >= 3
    public = location in ("STREET", "PUBLIC_SPACE")
    suspected = accumulation and public
    return dict(visible_waste_count=count, accumulation_evidence=accumulation,
                suspected_dumping=suspected, requires_admin_review=suspected,
                suspicion_level="POSSIBLE" if suspected else "UNCERTAIN",
                evidence_score=min(count, 3) + int(suspected),
                explanation=(f"{count} container detections (bottles or cups). Material and waste status unknown. " +
                             ("Possible accumulation in a reported public location."
                              if suspected else "Insufficient evidence of public dumping.") +
                             " Object counts cannot establish disposal or illegality."))

# Workflow state machines

Request: open -> offers_received -> ordered -> completed. Escalation: open/offers_received -> supplier_sourcing -> supplier_offers_received -> (supplier selected) back to open/offers_received. Any non-final state -> cancelled.

Offer: pending -> accepted | rejected | withdrawn. Sourcing offer: pending -> accepted | rejected | withdrawn; accepted fulfilment: sourcing -> shipped -> delivered.

Order: pending -> confirmed -> processing -> shipped -> delivered -> completed (buyer confirms). Cancel allowed before shipped (seller) or while pending (buyer); cancellation restores stock and reopens the request.

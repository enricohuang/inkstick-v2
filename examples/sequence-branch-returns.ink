@startuml
actor Clerk

Clerk -> Register ++: Request the release entry
alt entry ready
  Register -> Ledger ++: Read the recorded review
  return Review recorded
else entry pending
  Register -> Queue ++: Schedule a new review
  return Review scheduled
end
return Release state confirmed
@enduml

@startuml
title Template handoff
participant Clerk%breakline()participant Reviewer
!$owner = "Dispatch"
Clerk -> Reviewer: Template owner %dollar()owner%breakline()Reviewer --> Clerk: Resolved owner $owner
Clerk -> Reviewer: Keep %percent()upper(Pending) as literal text
@enduml

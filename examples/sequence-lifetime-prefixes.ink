@startuml
actor Clerk

Clerk -> Archive: Verify space for a release tray
create Tray <- Archive: Open the release tray
Tray -> Clerk: Present the approved release
destroy Clerk -> Tray: Close the tray instance
@enduml

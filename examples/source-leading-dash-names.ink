@startuml
class "Pickup desk" as -Desk
class -Intake.Dock
class Manifest
-Desk -> -Intake.Dock : send the package
-Intake.Dock --> Manifest : record the arrival
@enduml

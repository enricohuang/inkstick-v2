@startuml
skinparam groupInheritance 2
interface ParcelReceiver
class VanIntake
class AirIntake
class ManualIntake
ParcelReceiver <|.. VanIntake
ParcelReceiver <|.. AirIntake
ManualIntake ..|> ParcelReceiver
@enduml

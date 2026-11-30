@startuml
title Seal acknowledgement
Intake -> Review: Inspect <$seal*2>
sprite $seal [3x4/4] {
  DJe
  W0m
}
sprite $flag {
  FFF
  0F0
}
Review --> Intake: <$flag> ready
@enduml

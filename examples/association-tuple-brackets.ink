@startuml
class Crate
class Seal
class Checklist
Crate -- Seal : closes
(Crate, Seal) ..left[#tomato]..> Checklist : record seal inspection
@enduml

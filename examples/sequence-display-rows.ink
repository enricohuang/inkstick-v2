@startuml
title Dock confirmation
participant "Dock%n()Control" as Dock
participant Reader
Reader -> Dock: Inspect seal%newline()Read batch 41
Dock --> Reader: Save C:%backslash()dock%backslash()rack
opt Bay%n()clear
ref over Reader, Dock: Audit%n()trail
end
@enduml

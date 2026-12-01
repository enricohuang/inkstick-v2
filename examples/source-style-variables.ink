@startuml
<style>
root { --badge: #eaf2ff; --ink: #234672; --outline: 2 }
class { BackgroundColor var(--badge); LineColor var(--ink); LineThickness var(--outline) }
@media (prefers-color-scheme:dark) {
  root { --badge: #334963 }
  class { BackgroundColor var(--badge) }
}
</style>
class "Inspection plan" as Plan
class "Signed record" as Record
Plan --> Record : collects
@enduml

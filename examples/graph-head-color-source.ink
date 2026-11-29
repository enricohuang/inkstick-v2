class Reception
class Ledger
class Archive

Reception --> Ledger: Record late return
<style>
classDiagram {
  Arrow {
    LineColor #358367;
    HeadColor #6c46a0;
  }
}
</style>
Ledger --> Archive: Send receipt

skinparam ArrowHeadColor #437dad|#9b6d25
Archive --|> Ledger: Receipt types

skinparam arrow {
  HeadColor none
}
Reception ..> Archive: Retain trace

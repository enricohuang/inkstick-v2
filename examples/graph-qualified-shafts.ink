class Reception
class Ledger
class Index

Reception --> Ledger <<retention>>: Older receipt

<style>
.retention {
  Arrow {
    LineColor #358367;
    LineThickness 3;
    LineStyle 6-3;
  }
}
</style>

Ledger --> Index <<retention>>: Record retention

<style>
.retention {
  Arrow {
    LineColor #437dad|#9b6d25;
  }
}
</style>

Index --> Reception <<retention>>: Apply new policy
Reception --> Index: Ordinary lookup

class Reception
class Ledger
class Vault

Reception --> Ledger #line:358367;line.dotted;text:7652a1 [[https://example.org/records]] <<review>> : File the receipt
Ledger -[#7652a1,thickness=3]-> Vault #line:358367;line.dashed : Archive the duplicate
Vault --> Reception #2d7085:Return the signed copy

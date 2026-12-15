# Furever Found in Fremont

The public website of a small volunteer-run animal rescue. It shows the rescue's Adoptable Animals, which come live from PawPlacer, the rescue's records system.

## Language

### Animals

**Animal**:
A dog, cat or other creature in the rescue's care. This is the canonical word, in docs and on the site.
_Avoid_: Pet as the main term. Visitor copy may use "pet" now and then so a sentence doesn't repeat "animal", for example a household's other pets. Code names that mirror PawPlacer (`/api/pets`, `pets.list`) keep "pet".

**Adoptable**:
An Animal the site shows to the public. It must be all three: PawPlacer status Available, marked Visible to adopters, and not a sample record. An Animal whose adoption is pending is not Adoptable.
_Avoid_: Available (PawPlacer's status alone), listed, public

**Age category**:
An Animal's life stage as set in PawPlacer: Baby, Young, Adult or Senior. Visitors see a Baby dog as "Puppy" and a Baby cat as "Kitten". Every other Baby stays "Baby".
_Avoid_: Youngest (PawPlacer's old name for Baby)

### Fees

**Adoption fee**:
The price to adopt one Animal: its own fee in PawPlacer, or the Fee rules' price when it has none.
_Avoid_: Price, cost

**Fee rules**:
The general adoption prices set up in PawPlacer, used for any Animal without its own fee.
_Avoid_: Fee schedule

**Fee list**:
The hand-written prices and discounts on the Adopt page. It must agree with the Fee rules.
_Avoid_: Price list

### Systems

**PawPlacer**:
The rescue's records system and the single source of truth for Animals.
_Avoid_: the database, the backend

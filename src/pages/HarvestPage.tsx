import { Link } from 'react-router-dom'
import { Scissors } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function HarvestPage() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Harvest</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Find LTCG opportunities and simulate tax-efficient sales
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scissors className="h-5 w-5 text-primary" />
            Coming next
          </CardTitle>
          <CardDescription>
            The harvesting scanner and sale simulator ship after this vertical slice. For now,
            review LTCG-eligible lots on Portfolio and your exemption headroom on Home.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/portfolio">View portfolio lots</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/">Check exemption headroom</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

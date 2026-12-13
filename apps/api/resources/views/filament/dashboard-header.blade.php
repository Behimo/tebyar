@php
    use App\Filament\Access;
    use App\Filament\Labels;
    use App\Filament\Resources\ReportResource;
    use App\Filament\Resources\SupportTicketResource;
    use App\Filament\Resources\VerificationRequestResource;
    use App\Models\Report;
    use App\Models\SupportTicket;
    use App\Models\VerificationRequest;

    $user = auth()->user();
    $pendingVerifications = Access::allows(['admin', 'support'])
        ? VerificationRequest::query()->where('status', 'pending')->count()
        : 0;
    $openReports = Access::allows(['admin', 'moderator'])
        ? Report::query()->where('status', 'open')->count()
        : 0;
    $openTickets = Access::allows(['admin', 'support'])
        ? SupportTicket::query()->where('status', 'open')->count()
        : 0;
@endphp

<div class="tebmoon-dash-hero">
    <div>
        <h1 class="tebmoon-dash-hero-title">سلام {{ $user?->name ?? 'همکار گرامی' }}</h1>
        <p class="tebmoon-dash-hero-sub">
            نقش شما: {{ Labels::staffRole($user?->staff_role) }} · نمای کلی سلامت و فعالیت شبکه تخصصی طبمون
        </p>
    </div>

    <div class="tebmoon-dash-hero-meta">
        @if (Access::allows(['admin', 'support']) && $pendingVerifications > 0)
            <a href="{{ VerificationRequestResource::getUrl() }}" class="tebmoon-dash-pill">
                <span>{{ $pendingVerifications }} درخواست احراز منتظر</span>
            </a>
        @endif

        @if (Access::allows(['admin', 'moderator']) && $openReports > 0)
            <a href="{{ ReportResource::getUrl() }}" class="tebmoon-dash-pill">
                <span>{{ $openReports }} گزارش باز</span>
            </a>
        @endif

        @if (Access::allows(['admin', 'support']) && $openTickets > 0)
            <a href="{{ SupportTicketResource::getUrl() }}" class="tebmoon-dash-pill">
                <span>{{ $openTickets }} تیکت باز</span>
            </a>
        @endif
    </div>
</div>

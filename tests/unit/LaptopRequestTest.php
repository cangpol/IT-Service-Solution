<?php

declare(strict_types=1);

use App\Libraries\LaptopRequestService;
use CodeIgniter\I18n\Time;
use Config\AuthGroups;
use PHPUnit\Framework\TestCase;

final class LaptopRequestTest extends TestCase
{
    public function testLetterNumberUsesRomanMonth(): void
    {
        $svc = new LaptopRequestService();

        $this->assertSame('007/REK-LPT/BTI/XII/2026', $svc->letterNumber(7, Time::parse('2026-12-12 10:00:00'), 'REK-LPT/BTI'));
        $this->assertSame('120/X/IV/2027', $svc->letterNumber(120, Time::parse('2027-04-01 08:00:00'), 'X'));
    }

    public function testVerifyCodeIsRandomAndUnambiguous(): void
    {
        $svc = new LaptopRequestService();
        $a   = $svc->newVerifyCode();

        $this->assertMatchesRegularExpression('/^[A-HJ-NP-Z2-9]{20}$/', $a);
        $this->assertNotSame($a, $svc->newVerifyCode());
    }

    public function testWorkflowGuards(): void
    {
        $svc = new LaptopRequestService();
        $spec = ['spec_cpu' => 'i5', 'spec_ram' => '8 GB', 'spec_storage' => '512 GB', 'spec_display' => '14"', 'spec_os' => 'Win 11'];

        $this->assertTrue($svc->isOpen(['status' => 'submitted']));
        $this->assertTrue($svc->canCancel(['status' => 'verified']));
        $this->assertFalse($svc->canCancel(['status' => 'approved']));
        $this->assertFalse($svc->isOpen(['status' => 'rejected']));

        $this->assertTrue($svc->hasCompleteSpec($spec));
        $this->assertFalse($svc->hasCompleteSpec(['spec_os' => ''] + $spec));

        $this->assertTrue($svc->canExportLetter(['status' => 'approved', 'letter_number' => '001/X/I/2026', 'verify_code' => 'ABC']));
        $this->assertFalse($svc->canExportLetter(['status' => 'verified', 'letter_number' => null, 'verify_code' => null]));
    }

    public function testRbacMatrix(): void
    {
        $cfg = new AuthGroups();

        $this->assertSame(['superadmin', 'admin', 'technician', 'lecturer', 'user'], array_keys($cfg->groups));
        $this->assertContains('laptop.request', $cfg->matrix['lecturer']);
        $this->assertContains('laptop.review', $cfg->matrix['admin']);
        $this->assertNotContains('signature.manage', $cfg->matrix['admin']);
        $this->assertNotContains('roles.elevated', $cfg->matrix['admin']);
        $this->assertContains('signature.manage', $cfg->matrix['superadmin']);
        $this->assertNotContains('laptop.review', $cfg->matrix['technician']);
        $this->assertSame([], $cfg->matrix['user']);
        foreach ($cfg->matrix as $perms) {
            foreach ($perms as $p) {
                $this->assertArrayHasKey($p, $cfg->permissions);
            }
        }
    }
}

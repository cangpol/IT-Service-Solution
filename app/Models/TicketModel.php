<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class TicketModel extends Model
{
    protected $table         = 'tickets';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = true;
    protected $allowedFields = ['ticket_number','tracking_token_hash','title','description','category_id','ticket_type','urgency','priority','status','requester_user_id','requester_name','requester_email','requester_phone','requester_identifier','location','assigned_to','response_due_at','resolution_due_at','sla_paused_at','sla_paused_seconds','sla_alerted_at','first_response_at','resolved_at','closed_at','is_spam','spam_reason','submit_ip','privacy_accepted_at','updated_at','spam_score','spam_flags','spam_reviewed','reporter_type'];
}
